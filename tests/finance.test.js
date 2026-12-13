const test = require("node:test");
const assert = require("node:assert");
const Finance = require("../js/finance.js");

const transactions = [
  { id: "1", description: "Groceries", amount: 2000, type: "expense", category: "Food", date: "2026-10-03" },
  { id: "2", description: "Rent", amount: 24000, type: "expense", category: "Rent", date: "2026-10-01" },
  { id: "3", description: "Salary", amount: 85000, type: "income", category: "Salary", date: "2026-10-01" },
  { id: "4", description: "Cab", amount: 900, type: "expense", category: "Transport", date: "2026-09-28" }
];

test("getBudgetStatus counts only that month's expenses", function () {
  const status = Finance.getBudgetStatus(transactions, "2026-10", 30000);
  assert.deepStrictEqual(status, { budget: 30000, spent: 26000, remaining: 4000 });
});

test("getBudgetStatus ignores income", function () {
  const status = Finance.getBudgetStatus(transactions, "2026-10", 30000);
  assert.strictEqual(status.spent, 26000);
});

test("getBudgetStatus ignores other months", function () {
  const status = Finance.getBudgetStatus(transactions, "2026-09", 5000);
  assert.deepStrictEqual(status, { budget: 5000, spent: 900, remaining: 4100 });
});

test("getBudgetStatus goes negative when overspent", function () {
  const status = Finance.getBudgetStatus(transactions, "2026-10", 20000);
  assert.strictEqual(status.remaining, -6000);
});

test("getCategoryBreakdown groups expense totals by category", function () {
  const expenses = [
    { amount: 120.25, type: "expense", category: "Food" },
    { amount: 79.75, type: "expense", category: "Food" },
    { amount: 50, type: "expense", category: "Transport" },
    { amount: 25, type: "expense", category: "Shopping" }
  ];

  assert.deepStrictEqual(Finance.getCategoryBreakdown(expenses), [
    { category: "Food", total: 200, percent: 72.73 },
    { category: "Transport", total: 50, percent: 18.18 },
    { category: "Shopping", total: 25, percent: 9.09 }
  ]);
});

test("getCategoryBreakdown excludes income from category totals", function () {
  const mixedTransactions = [
    { amount: 100, type: "expense", category: "Food" },
    { amount: 5000, type: "income", category: "Salary" }
  ];

  assert.deepStrictEqual(Finance.getCategoryBreakdown(mixedTransactions), [
    { category: "Food", total: 100, percent: 100 }
  ]);
});

test("monthly category totals exclude transactions from other months", function () {
  const monthlyTransactions = [
    { amount: 125, type: "expense", category: "Food", date: "2026-10-12" },
    { amount: 75, type: "expense", category: "Transport", date: "2026-10-18" },
    { amount: 400, type: "expense", category: "Food", date: "2026-09-30" },
    { amount: 2000, type: "income", category: "Salary", date: "2026-10-01" }
  ];
  const octoberTransactions = Finance.filterTransactions(monthlyTransactions, { month: "2026-10" });

  assert.deepStrictEqual(Finance.getCategoryBreakdown(octoberTransactions), [
    { category: "Food", total: 125, percent: 62.5 },
    { category: "Transport", total: 75, percent: 37.5 }
  ]);
});

test("getCategoryBreakdown puts the highest-spending category first", function () {
  const expenses = [
    { amount: 300, type: "expense", category: "Transport" },
    { amount: 900, type: "expense", category: "Rent" },
    { amount: 150, type: "expense", category: "Food" }
  ];
  const breakdown = Finance.getCategoryBreakdown(expenses);

  assert.strictEqual(breakdown[0].category, "Rent");
  assert.strictEqual(breakdown[0].total, 900);
});

test("getCategoryBreakdown returns an empty list when there are no transactions", function () {
  assert.deepStrictEqual(Finance.getCategoryBreakdown([]), []);
});

test("getCategoryBreakdown calculates decimal amounts accurately", function () {
  const expenses = [
    { amount: 0.1, type: "expense", category: "Food" },
    { amount: 0.2, type: "expense", category: "Food" },
    { amount: 0.2, type: "expense", category: "Transport" }
  ];

  assert.deepStrictEqual(Finance.getCategoryBreakdown(expenses), [
    { category: "Food", total: 0.3, percent: 60 },
    { category: "Transport", total: 0.2, percent: 40 }
  ]);
});

test("removeTransactionById removes the filtered transaction and preserves others", function () {
  const allTransactions = [
    { id: "newer", date: "2026-11-02", type: "expense", category: "Food", amount: 50 },
    { id: "selected", date: "2026-10-12", type: "expense", category: "Food", amount: 100 },
    { id: "older", date: "2026-09-10", type: "expense", category: "Transport", amount: 25 }
  ];
  const visibleTransactions = Finance.filterTransactions(allTransactions, { month: "2026-10" });
  const remainingTransactions = Finance.removeTransactionById(
    allTransactions,
    visibleTransactions[0].id
  );

  assert.deepStrictEqual(remainingTransactions.map(function (transaction) {
    return transaction.id;
  }), ["newer", "older"]);
});
