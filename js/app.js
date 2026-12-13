/**
 * app.js
 * ------
 * Connects the web page to the logic in finance.js.
 * It reads what the person types, saves their data in the browser,
 * and redraws the page whenever something changes.
 */

// ----- Settings you can change -----
const LOCALE = "en-IN";           // controls number and date style
const CURRENCY = "INR";           // the currency code, for example "USD" or "EUR"
const STORAGE_KEY = "personal-finance-tracker.transactions";
const BUDGET_KEY = "personal-finance-tracker.budgets";

// ----- The app's memory while the page is open -----
const state = {
  transactions: [],               // always kept newest-first
  filters: { month: "all", category: "all" },
  budgets: {}                     // one amount per month, for example { "2026-10": 30000 }
};

// ----- Page elements we need to talk to -----
const form = document.getElementById("transaction-form");
const descriptionInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const amountError = document.getElementById("amount-error");
const categorySelect = document.getElementById("category");
const dateInput = document.getElementById("date");
const statusMessage = document.getElementById("status");

const monthFilter = document.getElementById("filter-month");
const categoryFilter = document.getElementById("filter-category");

const totalIncome = document.getElementById("total-income");
const totalExpenses = document.getElementById("total-expenses");
const totalBalance = document.getElementById("total-balance");
const savingsRate = document.getElementById("savings-rate");

const breakdownList = document.getElementById("breakdown-list");
const breakdownEmpty = document.getElementById("breakdown-empty");
const categoryChart = document.getElementById("category-chart");
const categoryChartTotal = document.getElementById("category-chart-total");
const cashflowChart = document.getElementById("cashflow-chart");

const transactionList = document.getElementById("transaction-list");
const transactionsEmpty = document.getElementById("transactions-empty");
const transactionCount = document.getElementById("transaction-count");
const navTransactionCount = document.getElementById("nav-transaction-count");

const budgetLabel = document.getElementById("budget-label");
const budgetInput = document.getElementById("budget-input");
const budgetSave = document.getElementById("budget-save");
const budgetRemaining = document.getElementById("budget-remaining");
const budgetWarning = document.getElementById("budget-warning");

const resetButton = document.getElementById("reset-button");

// ----- Saving and loading -----

function saveTransactions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.transactions));
  } catch (error) {
    setStatus("Could not save to this browser. Your changes will be lost when you close the page.", true);
  }
}

function loadTransactions() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return Finance.sortByDateDesc(parsed);
      }
    }
  } catch (error) {
    // If the saved data is damaged, fall through and start with samples.
  }
  return Finance.buildSampleTransactions(new Date());
}

function saveBudgets() {
  try {
    localStorage.setItem(BUDGET_KEY, JSON.stringify(state.budgets));
  } catch (error) {
    setStatus("Could not save to this browser. Your changes will be lost when you close the page.", true);
  }
}

function loadBudgets() {
  try {
    const saved = localStorage.getItem(BUDGET_KEY);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (error) {
    // If the saved data is damaged, start with no budgets.
  }
  return {};
}

// ----- Small helpers -----

function formatMoney(amount) {
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: CURRENCY
  }).format(amount);
}

function formatMonth(monthText) {
  // monthText looks like "2026-10"
  const parts = monthText.split("-");
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
  return date.toLocaleDateString(LOCALE, { month: "long", year: "numeric" });
}

function formatDay(dateText) {
  // dateText looks like "2026-10-05"
  const parts = dateText.split("-");
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return date.toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" });
}

function setStatus(message, isError) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("is-error", Boolean(isError));
}

function selectedType() {
  return form.elements["type"].value;
}

function fillSelect(select, options, selectedValue) {
  select.innerHTML = "";
  options.forEach(function (option) {
    const element = document.createElement("option");
    element.value = option.value;
    element.textContent = option.label;
    select.appendChild(element);
  });
  select.value = selectedValue;
}

// ----- Drawing the page -----

function renderFormCategories() {
  const options = Finance.getCategoriesFor(selectedType()).map(function (name) {
    return { value: name, label: name };
  });
  fillSelect(categorySelect, options, options[0].value);
}

function renderFilters() {
  // Month filter: "All time" plus every month that has data.
  const monthOptions = [{ value: "all", label: "All time" }].concat(
    Finance.getAvailableMonths(state.transactions).map(function (month) {
      return { value: month, label: formatMonth(month) };
    })
  );
  const monthStillExists = monthOptions.some(function (o) {
    return o.value === state.filters.month;
  });
  if (!monthStillExists) {
    state.filters.month = "all";
  }
  fillSelect(monthFilter, monthOptions, state.filters.month);

  // Category filter: "All categories" plus every category.
  const everyCategory = Finance.INCOME_CATEGORIES.concat(Finance.EXPENSE_CATEGORIES);
  const categoryOptions = [{ value: "all", label: "All categories" }].concat(
    everyCategory.map(function (name) {
      return { value: name, label: name };
    })
  );
  fillSelect(categoryFilter, categoryOptions, state.filters.category);
}

function renderSummary(visible) {
  const totals = Finance.calculateTotals(visible);
  totalIncome.textContent = formatMoney(totals.income);
  totalExpenses.textContent = formatMoney(totals.expenses);
  totalBalance.textContent = formatMoney(totals.balance);
  totalBalance.classList.toggle("is-negative", totals.balance < 0);
  savingsRate.textContent = totals.income > 0
    ? Math.round((totals.balance / totals.income) * 100) + "%"
    : "—";
}

function renderCashFlow() {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const today = new Date();
  const monthlyTotals = [];

  for (let offset = 5; offset >= 0; offset -= 1) {
    const monthDate = new Date(today.getFullYear(), today.getMonth() - offset, 1);
    const month = Finance.toDateString(monthDate).slice(0, 7);
    const totals = Finance.calculateTotals(
      Finance.filterTransactions(state.transactions, { month: month })
    );
    monthlyTotals.push({
      month: month,
      label: monthDate.toLocaleDateString(LOCALE, { month: "short" }),
      income: totals.income,
      expenses: totals.expenses
    });
  }

  while (cashflowChart.firstChild) {
    cashflowChart.removeChild(cashflowChart.firstChild);
  }

  const chartTop = 22;
  const chartBottom = 202;
  const chartLeft = 54;
  const chartRight = 622;
  const maxAmount = Math.max.apply(null, monthlyTotals.map(function (item) {
    return Math.max(item.income, item.expenses);
  })) || 1;
  const points = monthlyTotals.map(function (item, index) {
    const x = chartLeft + (chartRight - chartLeft) * index / (monthlyTotals.length - 1);
    return {
      x: x,
      incomeY: chartBottom - (item.income / maxAmount) * (chartBottom - chartTop),
      expenseY: chartBottom - (item.expenses / maxAmount) * (chartBottom - chartTop)
    };
  });

  function addSvgElement(name, attributes) {
    const element = document.createElementNS(svgNamespace, name);
    Object.keys(attributes).forEach(function (key) {
      element.setAttribute(key, attributes[key]);
    });
    cashflowChart.appendChild(element);
    return element;
  }

  const defs = document.createElementNS(svgNamespace, "defs");
  const gradient = document.createElementNS(svgNamespace, "linearGradient");
  gradient.setAttribute("id", "cashflow-income-area");
  gradient.setAttribute("x1", "0");
  gradient.setAttribute("y1", "0");
  gradient.setAttribute("x2", "0");
  gradient.setAttribute("y2", "1");
  [
    { offset: "0%", color: "#08d6a0", opacity: "0.24" },
    { offset: "100%", color: "#08d6a0", opacity: "0" }
  ].forEach(function (stopData) {
    const stop = document.createElementNS(svgNamespace, "stop");
    stop.setAttribute("offset", stopData.offset);
    stop.setAttribute("stop-color", stopData.color);
    stop.setAttribute("stop-opacity", stopData.opacity);
    gradient.appendChild(stop);
  });
  defs.appendChild(gradient);
  cashflowChart.appendChild(defs);

  [0, 1, 2, 3, 4].forEach(function (index) {
    const y = chartTop + (chartBottom - chartTop) * index / 4;
    addSvgElement("line", {
      x1: chartLeft,
      y1: y,
      x2: chartRight,
      y2: y,
      class: "chart-gridline"
    });
  });

  const incomePath = points.map(function (point, index) {
    return (index === 0 ? "M " : "L ") + point.x + " " + point.incomeY;
  }).join(" ");
  const incomeArea = incomePath + " L " + chartRight + " " + chartBottom +
    " L " + chartLeft + " " + chartBottom + " Z";
  addSvgElement("path", { d: incomeArea, class: "chart-income-area" });
  addSvgElement("path", { d: incomePath, class: "chart-income-line" });
  addSvgElement("path", {
    d: points.map(function (point, index) {
      return (index === 0 ? "M " : "L ") + point.x + " " + point.expenseY;
    }).join(" "),
    class: "chart-expense-line"
  });

  points.forEach(function (point, index) {
    addSvgElement("circle", {
      cx: point.x,
      cy: point.incomeY,
      r: index === points.length - 1 ? 4 : 3,
      class: "chart-income-point"
    });
    addSvgElement("circle", {
      cx: point.x,
      cy: point.expenseY,
      r: 2.5,
      class: "chart-expense-point"
    });
    const monthLabel = addSvgElement("text", {
      x: point.x,
      y: 235,
      "text-anchor": "middle",
      class: "chart-month-label"
    });
    monthLabel.textContent = monthlyTotals[index].label;
  });
}

/** The month the budget applies to: the chosen month, or this month for "All time". */
function budgetMonth() {
  if (state.filters.month !== "all") {
    return state.filters.month;
  }
  return Finance.toDateString(new Date()).slice(0, 7);
}

function renderBudget() {
  const month = budgetMonth();
  const budget = state.budgets[month];
  budgetLabel.textContent = "Budget for " + formatMonth(month) + " (₹)";

  if (typeof budget !== "number") {
    budgetInput.value = "";
    budgetRemaining.textContent = "No budget set for this month.";
    budgetRemaining.classList.remove("is-negative");
    budgetWarning.hidden = true;
    return;
  }

  const status = Finance.getBudgetStatus(state.transactions, month, budget);
  budgetInput.value = status.budget;
  budgetRemaining.textContent =
    "Left to spend: " + formatMoney(status.remaining) + " of " + formatMoney(status.budget);
  budgetRemaining.classList.toggle("is-negative", status.remaining < 0);

  if (status.remaining < 0) {
    budgetWarning.textContent =
      "⚠ You are " + formatMoney(-status.remaining) + " over your budget for " + formatMonth(month) + ".";
    budgetWarning.hidden = false;
  } else {
    budgetWarning.hidden = true;
  }
}

function renderBreakdown(visible) {
  const breakdown = Finance.getCategoryBreakdown(visible);
  breakdownList.innerHTML = "";
  breakdownEmpty.hidden = breakdown.length > 0;
  const totalSpent = breakdown.reduce(function (total, item) {
    return total + item.total;
  }, 0);
  const chartColors = ["#4f46e5", "#0ea5a4", "#f59e0b", "#ec4899", "#8b5cf6", "#2563eb", "#14b8a6", "#f97316", "#64748b"];
  const highestTotal = breakdown.length
    ? Math.max(...breakdown.map(function (item) { return item.total; }))
    : 0;
  let chartPosition = 0;
  const chartSegments = breakdown.map(function (item, index) {
    const segmentStart = chartPosition;
    chartPosition += totalSpent ? (item.total / totalSpent) * 100 : 0;
    return chartColors[index % chartColors.length] + " " + segmentStart + "% " + chartPosition + "%";
  });
  categoryChart.style.background = chartSegments.length
    ? "conic-gradient(" + chartSegments.join(", ") + ")"
    : "conic-gradient(#e9edf5 0% 100%)";
  categoryChartTotal.textContent = formatMoney(totalSpent);
  categoryChart.setAttribute(
    "aria-label",
    breakdown.length
      ? "Expense breakdown by category. Total spent: " + formatMoney(totalSpent) + "."
      : "No expenses in this selection."
  );

  breakdown.forEach(function (item, index) {
    const row = document.createElement("li");
    row.className = "breakdown-row";
    if (item.total === highestTotal) {
      row.classList.add("breakdown-row--highest");
    }

    const label = document.createElement("div");
    label.className = "breakdown-label";

    const name = document.createElement("span");
    name.textContent = item.category;
    if (item.total === highestTotal) {
      const badge = document.createElement("span");
      badge.className = "highest-badge";
      badge.textContent = "Highest";
      name.appendChild(badge);
    }

    const amount = document.createElement("span");
    amount.className = "breakdown-amount";
    amount.textContent = formatMoney(item.total) + " (" + Math.round(item.percent) + "%)";

    label.appendChild(name);
    label.appendChild(amount);

    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.setProperty("--bar-color", chartColors[index % chartColors.length]);
    fill.style.width = item.percent + "%";
    track.appendChild(fill);

    row.appendChild(label);
    row.appendChild(track);
    breakdownList.appendChild(row);
  });
}

function renderTransactions(visible) {
  transactionList.innerHTML = "";
  transactionsEmpty.hidden = visible.length > 0;
  transactionCount.textContent =
    visible.length + (visible.length === 1 ? " transaction" : " transactions");
  navTransactionCount.textContent = visible.length > 99 ? "99+" : String(visible.length);

  visible.forEach(function (t) {
    const row = document.createElement("li");
    row.className = "transaction-row";

    const main = document.createElement("div");
    main.className = "transaction-main";

    const title = document.createElement("span");
    title.className = "transaction-title";
    title.textContent = t.description;

    const meta = document.createElement("span");
    meta.className = "transaction-meta";
    meta.textContent = t.category + ", " + formatDay(t.date);

    main.appendChild(title);
    main.appendChild(meta);

    const amount = document.createElement("span");
    amount.className = "transaction-amount " + (t.type === "income" ? "income" : "expense");
    amount.textContent = (t.type === "income" ? "+" : "-") + formatMoney(t.amount);

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "button-delete";
    deleteButton.textContent = "Delete";
    deleteButton.setAttribute("aria-label", "Delete " + t.description);
    deleteButton.dataset.transactionId = t.id;

    row.appendChild(main);
    row.appendChild(amount);
    row.appendChild(deleteButton);
    transactionList.appendChild(row);
  });
}

function render() {
  renderFilters();
  const visible = Finance.filterTransactions(state.transactions, state.filters);
  renderSummary(visible);
  renderCashFlow();
  renderBudget();
  renderBreakdown(visible);
  renderTransactions(visible);
}

// ----- Reacting to what the person does -----

form.addEventListener("submit", function (event) {
  event.preventDefault();

  // If the amount box is empty, show a message right under it and stop here.
  if (amountInput.value.trim() === "") {
    amountError.textContent = "How much was it?";
    amountInput.focus();
    return;
  }
  amountError.textContent = "";

  try {
    const newTransaction = Finance.createTransaction({
      description: descriptionInput.value,
      amount: amountInput.value,
      type: selectedType(),
      category: categorySelect.value,
      date: dateInput.value
    });

    state.transactions = Finance.sortByDateDesc([newTransaction].concat(state.transactions));
    saveTransactions();
    render();

    // Put the form back to how it looks when the page first opens,
    // so it is ready for the next transaction.
    descriptionInput.value = "";
    amountInput.value = "";
    form.elements["type"].value = "expense";
    renderFormCategories();
    dateInput.value = Finance.toDateString(new Date());
    descriptionInput.focus();
    setStatus("Transaction added.", false);
  } catch (error) {
    setStatus(error.message, true);
  }
});

form.elements["type"].forEach(function (radio) {
  radio.addEventListener("change", renderFormCategories);
});

monthFilter.addEventListener("change", function () {
  state.filters.month = monthFilter.value;
  render();
});

categoryFilter.addEventListener("change", function () {
  state.filters.category = categoryFilter.value;
  render();
});

budgetSave.addEventListener("click", function () {
  const amount = Number(budgetInput.value);
  if (budgetInput.value.trim() === "" || !Number.isFinite(amount) || amount <= 0) {
    setStatus("Budget must be a number greater than zero.", true);
    return;
  }

  state.budgets[budgetMonth()] = Math.round(amount * 100) / 100;
  saveBudgets();
  render();
  setStatus("Budget saved for " + formatMonth(budgetMonth()) + ".", false);
});

transactionList.addEventListener("click", function (event) {
  const button = event.target.closest(".button-delete");
  if (!button) return;

  state.transactions = Finance.removeTransactionById(
    state.transactions,
    button.dataset.transactionId
  );

  saveTransactions();
  render();
  setStatus("Transaction deleted.", false);
});

resetButton.addEventListener("click", function () {
  const sure = window.confirm("Replace everything with the sample data? Your own entries will be removed.");
  if (!sure) return;

  state.transactions = Finance.buildSampleTransactions(new Date());
  state.filters = { month: "all", category: "all" };
  saveTransactions();
  render();
  setStatus("Sample data restored.", false);
});

// ----- Start the app -----

state.transactions = loadTransactions();
state.budgets = loadBudgets();
dateInput.value = Finance.toDateString(new Date());
renderFormCategories();
render();
