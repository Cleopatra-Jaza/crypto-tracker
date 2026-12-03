import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";

const MAX_ROWS = 100;

type IncomingRow = {
  coinId?: unknown;
  amount?: unknown;
  buyPrice?: unknown;
  date?: unknown;
};

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  return !Number.isNaN(new Date(value).getTime());
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const rows = (body as { rows?: unknown })?.rows;
  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: "No rows to import" }, { status: 400 });
  }
  if (rows.length > MAX_ROWS) {
    return NextResponse.json(
      { error: `Too many rows (max ${MAX_ROWS})` },
      { status: 400 }
    );
  }

  const valid: {
    coinId: string;
    amount: number;
    buyPrice: number;
    date: Date | null;
  }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = (rows[i] ?? {}) as IncomingRow;
    const { coinId, amount, buyPrice, date } = row;

    if (typeof coinId !== "string" || coinId.length === 0 || coinId.length > 100) {
      return NextResponse.json(
        { error: `Row ${i + 1}: invalid coinId` },
        { status: 400 }
      );
    }
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount >= 1e15) {
      return NextResponse.json(
        { error: `Row ${i + 1}: amount must be > 0 and < 1e15` },
        { status: 400 }
      );
    }
    if (
      typeof buyPrice !== "number" ||
      !Number.isFinite(buyPrice) ||
      buyPrice < 0 ||
      buyPrice >= 1e12
    ) {
      return NextResponse.json(
        { error: `Row ${i + 1}: buyPrice must be >= 0 and < 1e12` },
        { status: 400 }
      );
    }

    let parsedDate: Date | null = null;
    if (date != null && date !== "") {
      if (!isValidDate(date)) {
        return NextResponse.json(
          { error: `Row ${i + 1}: invalid date` },
          { status: 400 }
        );
      }
      parsedDate = new Date(date as string);
    }

    valid.push({ coinId, amount, buyPrice, date: parsedDate });
  }

  try {
    const userId = session.user.id;
    const imported = await db.$transaction(async (tx) => {
      let count = 0;
      for (const row of valid) {
        const existing = await tx.holding.findFirst({
          where: { userId, coinId: row.coinId },
          select: { id: true },
        });
        if (existing) {
          await tx.holding.update({
            where: { id: existing.id },
            data: {
              amount: row.amount,
              buyPrice: row.buyPrice,
              ...(row.date ? { createdAt: row.date } : {}),
            },
          });
        } else {
          await tx.holding.create({
            data: {
              userId,
              coinId: row.coinId,
              amount: row.amount,
              buyPrice: row.buyPrice,
              ...(row.date ? { createdAt: row.date } : {}),
            },
          });
        }
        count++;
      }
      return count;
    });

    return NextResponse.json({ imported });
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}