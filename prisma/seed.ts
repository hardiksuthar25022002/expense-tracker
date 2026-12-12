import { hash } from "bcryptjs";

import { PrismaClient } from "../src/generated/prisma";

const prisma = new PrismaClient();

const demoAccounts = [
  {
    name: "Everyday Checking",
    type: "BANK",
    currency: "USD",
    balance: "2450.00",
  },
  {
    name: "Cash Wallet",
    type: "CASH",
    currency: "USD",
    balance: "180.00",
  },
] as const;

function daysAgoUtc(days: number) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - days);
  return date;
}

const demoTransactions = [
  {
    id: "seed_demo_salary",
    account: "Everyday Checking",
    type: "INCOME",
    amount: "3200.00",
    category: "Salary",
    description: "Monthly salary",
    date: daysAgoUtc(10),
  },
  {
    id: "seed_demo_groceries",
    account: "Everyday Checking",
    type: "EXPENSE",
    amount: "84.32",
    category: "Groceries",
    description: "Weekly groceries",
    date: daysAgoUtc(4),
  },
  {
    id: "seed_demo_electricity",
    account: "Everyday Checking",
    type: "EXPENSE",
    amount: "76.20",
    category: "Utilities",
    description: "Electricity bill",
    date: daysAgoUtc(3),
  },
  {
    id: "seed_demo_coffee",
    account: "Cash Wallet",
    type: "EXPENSE",
    amount: "5.40",
    category: "Food & dining",
    description: "Coffee",
    date: daysAgoUtc(1),
  },
  {
    id: "seed_demo_cinema",
    account: "Cash Wallet",
    type: "EXPENSE",
    amount: "32.00",
    category: "Entertainment",
    description: "Movie tickets",
    date: daysAgoUtc(6),
  },
] as const;

async function main() {
  const email = "demo@ledgerly.app";
  const password = await hash("password123", 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: { password },
    create: {
      name: "Demo User",
      email,
      password,
    },
  });

  const accountsByName = new Map<string, { id: string }>();

  for (const account of demoAccounts) {
    const saved = await prisma.account.upsert({
      where: {
        userId_name: { userId: user.id, name: account.name },
      },
      update: {
        type: account.type,
        currency: account.currency,
      },
      create: {
        userId: user.id,
        name: account.name,
        type: account.type,
        currency: account.currency,
        balance: account.balance,
      },
    });

    accountsByName.set(saved.name, { id: saved.id });
  }

  const existingSeedTransactions = await prisma.transaction.count({
    where: { id: { in: demoTransactions.map((transaction) => transaction.id) } },
  });

  if (existingSeedTransactions === 0) {
    await prisma.$transaction(async (tx) => {
      for (const transaction of demoTransactions) {
        const account = accountsByName.get(transaction.account);

        if (!account) continue;

        await tx.transaction.create({
          data: {
            id: transaction.id,
            userId: user.id,
            accountId: account.id,
            type: transaction.type,
            amount: transaction.amount,
            category: transaction.category,
            description: transaction.description,
            date: transaction.date,
          },
        });

        await tx.account.update({
          where: { id: account.id },
          data: {
            balance:
              transaction.type === "EXPENSE"
                ? { decrement: transaction.amount }
                : { increment: transaction.amount },
          },
        });
      }
    });
  }

  console.log(`Seeded demo account: ${email} / password123`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
