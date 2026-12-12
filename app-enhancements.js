(() => {
  const root = document.querySelector('.app-shell');
  const byId = id => state.transactions.find(item => item.id === id);
  const amount = value => Number(String(value).replace(',','.').replace(/[^0-9.]/g,''));
  const categoriesFor = type => type === 'income' ? state.incomeCategories : state.expenseCategories;

  function applyCategoryOptions(form) {
    const select = form.querySelector('select[name="category"]');
    const type = form.querySelector('input[name="type"]')?.value || 'expense';
    if (!select || select.dataset.forType === type) return;
    const selected = select.value;
    const categories = categoriesFor(type);
    const allowed = categories.includes(selected) ? categories : [...categories, selected].filter(Boolean);
    select.innerHTML = `${allowed.map(category => `<option ${category === selected ? 'selected' : ''}>${category}</option>`).join('')}<option value="__new_category__">＋ Новая категория</option>`;
    select.dataset.forType = type;
  }

  function renderCalendarAmounts() {
    document.querySelectorAll('#view .calendar .day[data-day]').forEach(cell => {
      const date = cell.dataset.day;
      const transactions = txFor(date), plans = plansFor(date);
      const actualExpense = sum(transactions, item => item.type === 'expense');
      const actualIncome = sum(transactions, item => item.type === 'income');
      const plannedExpense = sum(plans, item => item.type === 'expense');
      const plannedIncome = sum(plans, item => item.type === 'income');
      const expense = actualExpense || plannedExpense;
      const income = actualIncome || plannedIncome;
      const signature = `${income}|${expense}|${actualIncome}|${actualExpense}`;
      if (cell.dataset.amountSignature === signature) return;
      cell.dataset.amountSignature = signature;
      cell.querySelectorAll('.day-amount,.day-status').forEach(item => item.remove());
      if (income) cell.insertAdjacentHTML('beforeend', `<span class="day-amount income">+${money(income)}</span>`);
      if (expense) cell.insertAdjacentHTML('beforeend', `<span class="day-amount expense">−${money(expense)}</span>`);
      if (income || expense) cell.insertAdjacentHTML('beforeend', `<span class="day-status">${actualExpense || actualIncome ? 'факт' : 'план'}</span>`);
    });
  }

  function renderRemainingPlanTotal() {
    const header = document.querySelector('#view .week-load .section-title');
    const label = header?.querySelector('.muted');
    if (!label) return;
    const total = sum(state.plans, plan => inMonth(plan.date) && plan.type === 'expense' && plan.status !== 'paid');
    const signature = `${state.month}|${total}`;
    if (label.dataset.planTotalSignature === signature) return;
    label.dataset.planTotalSignature = signature;
    label.classList.add('plan-total-label');
    label.innerHTML = `<strong>${money(total)}</strong><span>план расходов</span>`;
  }

  function enhanceIncomeAnalytics() {
    if (state.tab !== 'analytics') return;
    const incomeMetric = document.querySelector('#view .summary-grid .metric:first-child');
    if (!incomeMetric) return;
    incomeMetric.dataset.incomeBreakdown = '1';
    incomeMetric.classList.add('income-analytics-trigger');
  }

  function toggleIncomeAnalytics() {
    const existing = document.querySelector('#income-breakdown');
    if (existing) { existing.remove(); return; }
    const totals = {};
    state.transactions.filter(item => inMonth(item.date) && item.type === 'income').forEach(item => { totals[item.category] = (totals[item.category] || 0) + Number(item.amount); });
    const rows = Object.entries(totals).sort((a,b) => b[1] - a[1]);
    const card = document.createElement('section');
    card.id = 'income-breakdown';
    card.className = 'card income-breakdown';
    card.innerHTML = `<div class="section-title"><span>Доходы по категориям</span><span class="muted">${monthLabel(state.month)}</span></div>${rows.length ? rows.map(([name,value]) => `<div class="list-row"><span>${name}</span><strong class="income">${money(value)}</strong></div>`).join('') : '<div class="empty">Доходов за этот месяц пока нет</div>'}`;
    document.querySelector('#view .summary-grid')?.insertAdjacentElement('afterend', card);
  }

  function sectionRows(title) {
    const heading = [...document.querySelectorAll('#view .section-title')].find(item => item.firstElementChild?.textContent === title);
    return heading?.nextElementSibling?.querySelectorAll('.list-row') || [];
  }

  function addManageButtons(rows, items, type) {
    [...rows].forEach((row, index) => {
      if (row.querySelector('.entry-tools') || !items[index]) return;
      const tools = document.createElement('span');
      tools.className = 'entry-tools';
      tools.innerHTML = `<button data-edit-${type}="${items[index].id}">Изм.</button><button class="delete-entry" data-delete-${type}="${items[index].id}">×</button>`;
      row.append(tools);
    });
  }

  function applyFutureExpenseRule(form) {
    if (form.dataset.futureExpenseRule) return;
    form.dataset.futureExpenseRule = '1';
    form.onsubmit = event => { event.preventDefault(); const data = Object.fromEntries(new FormData(form)); const value = amount(data.amount); if (!value) return; const item = {id:uid(), ...data, amount:value}; if (data.type === 'expense' && data.date > today()) state.plans.push({...item, status:'planned'}); else state.transactions.push(item); save(); modalLayer.hidden = true; render(); };
  }

  function enhance() {
    document.querySelectorAll('#operation-form, #edit-transaction-form').forEach(applyCategoryOptions);
    document.querySelectorAll('#plan-operation-form').forEach(applyCategoryOptions);
    document.querySelectorAll('#operation-form').forEach(applyFutureExpenseRule);
    renderCalendarAmounts();
    renderRemainingPlanTotal();
    enhanceIncomeAnalytics();
    addManageButtons(sectionRows('Финансовые цели'), state.goals, 'goal');
    addManageButtons(sectionRows('Долги и обязательства'), state.obligations, 'obligation');
    const newOperation = document.querySelector('#operation-form');
    if (newOperation && !newOperation.dataset.defaultAccountSet) {
      newOperation.querySelector('select[name="accountId"]').value = 'tbank';
      newOperation.dataset.defaultAccountSet = '1';
    }
    const rows = [...document.querySelectorAll('#view .operation-row')];
    const ordered = state.transactions.slice().sort((a,b) => b.date.localeCompare(a.date));
    rows.forEach((row, index) => {
      if (row.querySelector('.entry-tools') || !ordered[index]) return;
      const tools = document.createElement('span');
      tools.className = 'entry-tools';
      tools.innerHTML = `<button data-edit-transaction="${ordered[index].id}">Изм.</button><button class="delete-entry" data-delete-transaction="${ordered[index].id}">×</button>`;
      row.append(tools);
    });
    const accounts = document.querySelector('#accounts-form');
    if (accounts && !accounts.querySelector('[data-balance-correction]')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button subtle correction-button';
      button.dataset.balanceCorrection = '1';
      button.textContent = 'Скорректировать остаток';
      accounts.append(button);
    }
  }

  function editTransaction(id) {
    const tx = byId(id);
    if (!tx) return;
    openModal(`<div class="modal-title"><h2>Изменить операцию</h2><button class="close" data-close>×</button></div><form id="edit-transaction-form"><div class="segmented"><button type="button" class="${tx.type === 'expense' ? 'active' : ''}" data-edit-type="expense">Расход</button><button type="button" class="${tx.type === 'income' ? 'income-active' : ''}" data-edit-type="income">Доход</button></div><input class="amount-input" name="amount" inputmode="decimal" value="${tx.amount}" required><input type="hidden" name="type" value="${tx.type}"><div class="form-row"><label>Категория</label><select name="category">${state.categories.map(category => `<option ${category === tx.category ? 'selected' : ''}>${category}</option>`).join('')}</select></div><div class="form-row"><label>Счёт</label><select name="accountId">${state.accounts.map(account => `<option value="${account.id}" ${account.id === tx.accountId ? 'selected' : ''}>${account.name}</option>`).join('')}</select></div><div class="form-row"><label>Дата</label><input name="date" type="date" value="${tx.date}" required></div><div class="form-row"><label>Комментарий</label><textarea name="note">${tx.note || ''}</textarea></div><button class="button primary">Сохранить изменения</button></form>`);
    const form = modalLayer.querySelector('#edit-transaction-form');
    applyCategoryOptions(form);
    const convert = document.createElement('button');
    convert.type = 'button';
    convert.className = 'button subtle';
    convert.textContent = 'Перенести в план';
    form.append(convert);
    convert.onclick = () => { const data = Object.fromEntries(new FormData(form)); const value = amount(data.amount); if (!value) return; state.plans.push({id:uid(), ...data, amount:value, status:'planned'}); state.transactions = state.transactions.filter(item => item.id !== tx.id); save(); modalLayer.hidden = true; render(); };
    form.querySelectorAll('[data-edit-type]').forEach(button => button.onclick = () => { form.type.value = button.dataset.editType; form.querySelectorAll('[data-edit-type]').forEach(item => item.className = item.dataset.editType === form.type.value ? (form.type.value === 'income' ? 'income-active' : 'active') : ''); });
    form.onsubmit = event => { event.preventDefault(); const data = Object.fromEntries(new FormData(form)); const value = amount(data.amount); if (!value) return; Object.assign(tx, data, {amount:value}); save(); modalLayer.hidden = true; render(); };
  }

  function correctionForm() {
    openModal(`<div class="modal-title"><h2>Корректировка остатка</h2><button class="close" data-close>×</button></div><form id="correction-form"><p class="inline-note">Укажите реальный остаток — приложение добавит разницу отдельной записью.</p><div class="form-row"><label>Счёт</label><select name="accountId">${updateBalances().map(account => `<option value="${account.id}">${account.name} — сейчас ${money(account.balance)}</option>`).join('')}</select></div><div class="form-row"><label>Реальный остаток</label><input name="actual" type="number" inputmode="decimal" required></div><button class="button primary">Сохранить корректировку</button></form>`);
    const form = modalLayer.querySelector('#correction-form');
    form.onsubmit = event => { event.preventDefault(); const data = Object.fromEntries(new FormData(form)); const current = updateBalances().find(account => account.id === data.accountId)?.balance || 0; const difference = Number(data.actual) - current; if (!difference) { modalLayer.hidden = true; return; } state.transactions.push({id:uid(), date:today(), type:difference > 0 ? 'income' : 'expense', category:'Корректировка остатка', amount:Math.abs(difference), accountId:data.accountId, note:`Реальный остаток: ${money(Number(data.actual))}`}); save(); modalLayer.hidden = true; render(); };
  }

  function editGoal(id) {
    const goal = state.goals.find(item => item.id === id);
    if (!goal) return;
    openModal(`<div class="modal-title"><h2>Изменить цель</h2><button class="close" data-close>×</button></div><form id="edit-goal-form"><div class="form-row"><label>Название</label><input name="name" value="${goal.name}" required></div><div class="form-row"><label>Сумма цели</label><input name="target" type="number" value="${goal.target}" required></div><div class="form-row"><label>Уже накоплено</label><input name="saved" type="number" value="${goal.saved}" required></div><button class="button primary">Сохранить изменения</button></form>`);
    modalLayer.querySelector('#edit-goal-form').onsubmit = event => { event.preventDefault(); const data = Object.fromEntries(new FormData(event.target)); Object.assign(goal, data, {target:Number(data.target), saved:Number(data.saved)}); save(); modalLayer.hidden = true; render(); };
  }

  function editObligation(id) {
    const obligation = state.obligations.find(item => item.id === id);
    if (!obligation) return;
    openModal(`<div class="modal-title"><h2>Изменить обязательство</h2><button class="close" data-close>×</button></div><form id="edit-obligation-form"><div class="form-row"><label>Название</label><input name="name" value="${obligation.name}" required></div><div class="form-row"><label>Тип</label><select name="kind">${['Рассрочка','Кредит','Долг'].map(kind => `<option ${kind === obligation.kind ? 'selected' : ''}>${kind}</option>`).join('')}</select></div><div class="form-row"><label>Ежемесячный платёж</label><input name="amount" type="number" value="${obligation.amount}" required></div><div class="form-row"><label>Осталось платежей</label><input name="left" type="number" value="${obligation.left}" required></div><button class="button primary">Сохранить изменения</button></form>`);
    modalLayer.querySelector('#edit-obligation-form').onsubmit = event => { event.preventDefault(); const data = Object.fromEntries(new FormData(event.target)); Object.assign(obligation, data, {amount:Number(data.amount), left:Number(data.left)}); save(); modalLayer.hidden = true; render(); };
  }

  function openPlanOperation(type = 'expense') {
    const categories = categoriesFor(type);
    openModal(`<div class="modal-title"><h2>Добавить в план</h2><button class="close" data-close>×</button></div><form id="plan-operation-form"><div class="segmented"><button type="button" class="${type === 'expense' ? 'active' : ''}" data-plan-type="expense">Расход</button><button type="button" class="${type === 'income' ? 'income-active' : ''}" data-plan-type="income">Доход</button></div><input class="amount-input" name="amount" inputmode="decimal" placeholder="0 ₽" required><input type="hidden" name="type" value="${type}"><div class="form-row"><label>Категория</label><select name="category">${categories.map(category => `<option>${category}</option>`).join('')}</select></div><div class="form-row"><label>Счёт</label><select name="accountId">${state.accounts.map(account => `<option value="${account.id}" ${account.id === 'tbank' ? 'selected' : ''}>${account.name}</option>`).join('')}</select></div><div class="form-row"><label>Дата</label><input name="date" type="date" value="${state.month}" required></div><div class="form-row"><label>Комментарий</label><textarea name="note" placeholder="Необязательно"></textarea></div><button class="button primary">Сохранить план</button></form>`);
    const form = modalLayer.querySelector('#plan-operation-form');
    form.querySelectorAll('[data-plan-type]').forEach(button => button.onclick = () => openPlanOperation(button.dataset.planType));
    form.onsubmit = event => { event.preventDefault(); const data = Object.fromEntries(new FormData(form)); const value = amount(data.amount); if (!value) return; state.plans.push({id:uid(), ...data, amount:value, status:'planned'}); save(); modalLayer.hidden = true; render(); };
  }

  function convertDuePlans() {
    const duePlans = state.plans.filter(plan => plan.status !== 'paid' && plan.date <= today());
    if (!duePlans.length) return false;
    duePlans.forEach(plan => { plan.status = 'paid'; state.transactions.push({id:uid(), date:plan.date, type:plan.type, category:plan.category, amount:Number(plan.amount), accountId:plan.accountId, note:plan.note || ''}); });
    save();
    return true;
  }

  document.addEventListener('click', event => {
    const edit = event.target.closest('[data-edit-transaction]');
    const remove = event.target.closest('[data-delete-transaction]');
    const correction = event.target.closest('[data-balance-correction]');
    const typeSwitch = event.target.closest('[data-type], [data-edit-type]');
    const editGoalButton = event.target.closest('[data-edit-goal]');
    const deleteGoalButton = event.target.closest('[data-delete-goal]');
    const editObligationButton = event.target.closest('[data-edit-obligation]');
    const deleteObligationButton = event.target.closest('[data-delete-obligation]');
    const incomeAnalytics = event.target.closest('[data-income-breakdown]');
    if (edit) editTransaction(edit.dataset.editTransaction);
    if (remove && confirm('Удалить эту операцию?')) { state.transactions = state.transactions.filter(item => item.id !== remove.dataset.deleteTransaction); save(); render(); }
    if (correction) correctionForm();
    if (typeSwitch) setTimeout(() => document.querySelectorAll('#operation-form, #edit-transaction-form').forEach(applyCategoryOptions));
    if (editGoalButton) editGoal(editGoalButton.dataset.editGoal);
    if (deleteGoalButton && confirm('Удалить эту финансовую цель?')) { state.goals = state.goals.filter(item => item.id !== deleteGoalButton.dataset.deleteGoal); save(); render(); }
    if (editObligationButton) editObligation(editObligationButton.dataset.editObligation);
    if (deleteObligationButton && confirm('Удалить это обязательство?')) { state.obligations = state.obligations.filter(item => item.id !== deleteObligationButton.dataset.deleteObligation); save(); render(); }
    if (incomeAnalytics) toggleIncomeAnalytics();
  });
  document.addEventListener('change', event => {
    const select = event.target.closest('select[name="category"]');
    if (!select || select.value !== '__new_category__') return;
    const form = select.closest('form');
    const type = form.querySelector('input[name="type"]')?.value || 'expense';
    const name = prompt(`Новая категория ${type === 'income' ? 'дохода' : 'расхода'}:`)?.trim();
    if (!name) { select.selectedIndex = 0; return; }
    const list = categoriesFor(type);
    if (!list.includes(name)) list.push(name);
    state.categories = [...new Set([...state.expenseCategories, ...state.incomeCategories])];
    save();
    select.dataset.forType = '';
    applyCategoryOptions(form);
    select.value = name;
  });
  document.addEventListener('click', event => {
    const planAdd = event.target.closest('[data-action="add"]');
    if (planAdd && state.tab === 'plan') { event.stopImmediatePropagation(); openPlanOperation(); }
  }, true);
  window.openPlanOperation = openPlanOperation;
  if (convertDuePlans()) render();
  new MutationObserver(enhance).observe(document.body, {childList:true, subtree:true});
  enhance();
})();

