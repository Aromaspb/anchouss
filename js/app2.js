/* Калькулятор Анчоус — вся логика на стороне браузера */
(function () {
  'use strict';
  var STORAGE_KEY = 'anchovy-calc-v1';
  var MAX_RESULTS = 100; // максимум вариантов в результатах
  /* ================= утилиты ================= */
  function num(v) { var n = parseInt(String(v).replace(/[\s\u00A0]/g, ''), 10); return isNaN(n) ? 0 : n; }
  /* calc.php (расширенная версия): зрительное разделение тысяч (каждые 3 цифры с конца)
     НЕПРОБЕЛЬНЫМ пробелом \u00A0 (не переносится, не обычный пробел).
     Для значений «= M×q» в результатах и полей «Уже набрано»/«Нужно набрать». */
  function groupNum(n) {
    n = Math.round(Number(n) || 0);
    var neg = n < 0; n = Math.abs(n);
    var s = String(n), out = '', c = 0;
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out;
      if (++c % 3 === 0 && i > 0) out = '\u00A0' + out;
    }
    return (neg ? '-' : '') + out;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '<', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* ================= состояние и сохранение ================= */
  function defaultState() {
    return {
      active: 0,
      tabs: [{ name: 'Вкладка 1', already: 0, target: 0, bonus: '', mults: [], results: [] }]
    };
  }
  /* Нормализует структуру состояния (используется и при загрузке из
     localStorage, и при импорте из вставленного текста). null если невалидно. */
  function normalizeState(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.tabs) || !s.tabs.length) return null;
    s.tabs = s.tabs.filter(function (t) { return t && typeof t === 'object'; });
    if (!s.tabs.length) return null;
    s.tabs.forEach(function (t) {
      if (typeof t.name !== 'string' || !t.name) t.name = 'Вкладка';
      t.already = num(t.already);
      t.target = num(t.target);
      t.bonus = (t.bonus === null || t.bonus === undefined || t.bonus === '') ? '' : String(t.bonus);
      t.mults = Array.isArray(t.mults) ? t.mults.map(function (x) {
        if (typeof x === 'number') return { v: x, tip: '' };
        if (x && typeof x.v === 'number') return { v: x.v, tip: (typeof x.tip === 'string' ? x.tip : '') };
        return null;
      }).filter(function (x) { return x && x.v > 0; }) : [];
      t.results = Array.isArray(t.results) ? t.results : [];
    });
    s.active = (typeof s.active === 'number' && s.active >= 0 && s.active < s.tabs.length) ? s.active : 0;
    return s;
  }
  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return normalizeState(JSON.parse(raw)) || defaultState();
    } catch (e) { return defaultState(); }
  }
  var state = loadState();
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* приватный режим */ }
  }
  function tab() { return state.tabs[state.active]; }
  /* ================= DOM ================= */
  var $tabs = document.getElementById('tabs');
  var $btnAddTab = document.getElementById('btn-add-tab');
  var $form = document.getElementById('calc-form');
  var $already = document.getElementById('already');
  var $target = document.getElementById('target');
  var $bonus = document.getElementById('bonus');
  var $chips = document.getElementById('chips');
  var $newMult = document.getElementById('new-mult');
  var $newMultTip = document.getElementById('new-mult-tip');
  var $btnAddMult = document.getElementById('btn-add-mult');
  var $btnCopyMults = document.getElementById('btn-copy-mults');
  var $btnAddList = document.getElementById('btn-add-list');
  var $modalList = document.getElementById('modal-list');
  var $listInput = document.getElementById('list-input');
  var $btnModalAdd = document.getElementById('btn-modal-add');
  var $btnModalCancel = document.getElementById('btn-modal-cancel');
  var $btnModalClose = document.getElementById('btn-modal-close');
  var $btnExport = document.getElementById('btn-export');
  var $btnImport = document.getElementById('btn-import');
  var $modalImport = document.getElementById('modal-import');
  var $importInput = document.getElementById('import-input');
  var $btnImportDo = document.getElementById('btn-import-do');
  var $btnImportCancel = document.getElementById('btn-import-cancel');
  var $btnImportClose = document.getElementById('btn-import-close');
  var $importFile = document.getElementById('import-file');
  var $importFileName = document.getElementById('import-file-name');
  var $importModeRadios = document.querySelectorAll('#modal-import input[name="import-mode"]');
  var $modalExport = document.getElementById('modal-export');
  var $exportInput = document.getElementById('export-input');
  var $btnExportDl = document.getElementById('btn-export-dl');
  var $btnExportCopy = document.getElementById('btn-export-copy');
  var $btnExportCancel = document.getElementById('btn-export-cancel');
  var $btnExportClose = document.getElementById('btn-export-close');
  var $btnReset = document.getElementById('btn-reset');
  var $results = document.getElementById('results');
  /* ================= вкладки ================= */
  function renderTabs() {
    $tabs.innerHTML = '';
    state.tabs.forEach(function (t, i) {
      var el = document.createElement('div');
      el.className = 'tab' + (i === state.active ? ' active' : '');
      el.setAttribute('role', 'tab');
      el.setAttribute('tabindex', '0');
      el.innerHTML = '<span class="tab-name">' + esc(t.name) + '</span>' +
        '<span class="tab-rename" title="Переименовать">&#9998;</span>' +
        '<span class="tab-x" title="Удалить вкладку">&#10005;</span>';
      el.addEventListener('click', function (e) {
        var tgt = e.target;
        if (tgt.classList.contains('tab-x')) removeTab(i);
        else if (tgt.classList.contains('tab-rename')) renameTab(i, el, t.name);
        else switchTab(i);
      });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target === el) switchTab(i);
      });
      $tabs.appendChild(el);
    });
  }
  function switchTab(i) {
    if (i === state.active) return;
    state.active = i;
    save();
    renderTabs();
    loadForm();
    renderChips();
    showSavedResults();
  }
  function addTab() {
    state.tabs.push({ name: 'Вкладка ' + (state.tabs.length + 1), already: 0, target: 0, bonus: '', mults: [], results: [] });
    state.active = state.tabs.length - 1;
    save();
    renderTabs();
    loadForm();
    renderChips();
    hideResults();
    $newMult.focus();
  }
  function removeTab(i) {
    var t = state.tabs[i];
    if (!confirm('Удалить вкладку «' + t.name + '» вместе с её множителями и результатами?')) return;
    state.tabs.splice(i, 1);
    if (state.active >= state.tabs.length) state.active = state.tabs.length - 1;
    if (state.active < 0) state.active = 0;
    save();
    renderTabs();
    loadForm();
    renderChips();
    showSavedResults();
  }
  function renameTab(i, tabEl, name) {
    var nameSpan = tabEl.querySelector('.tab-name');
    var input = document.createElement('input');
    input.className = 'tab-name-input';
    input.value = name;
    tabEl.replaceChild(input, nameSpan);
    input.focus();
    input.select();
    var done = false;
    function commit(saveIt) {
      if (done) return;
      done = true;
      var v = input.value.trim();
      if (saveIt && v) state.tabs[i].name = v;
      save();
      renderTabs();
    }
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commit(true); }
      else if (e.key === 'Escape') commit(false);
    });
    input.addEventListener('blur', function () { commit(true); });
  }
  /* ================= форма и множители ================= */
  function loadForm() {
    var t = tab();
    $already.value = t.already;
    $target.value = t.target;
    $bonus.value = t.bonus;
  }
  function readForm() {
    var t = tab();
    t.already = num($already.value);
    t.target = num($target.value);
    var b = $bonus.value.trim();
    t.bonus = (b === '' || num(b) <= 0) ? '' : b;
  }
  function renderChips() {
    var t = tab();
    $chips.innerHTML = '';
    /* «Копировать все» — невидима, если множителей нет (нечего копировать) */
    if ($btnCopyMults) $btnCopyMults.classList.toggle('hidden', !t.mults.length);
    if (!t.mults.length) {
      var e = document.createElement('span');
      e.className = 'chips-empty';
      e.textContent = 'Множители не добавлены';
      $chips.appendChild(e);
      return;
    }
    t.mults.forEach(function (mm, i) {
      var chip = document.createElement('span');
      chip.className = 'chip';
      /* .chip-x — УДАЛЕНИЕ множителя: иконка КОРОБИНЫ (SVG). Крестик больше
         не используется для удаления — он теперь = «Отмена» в редактировании. */
      chip.innerHTML = '<span class="chip-val" title="Нажмите, чтобы изменить множитель или подсказку">' + esc(mm.v) + '</span>' +
        '<button type="button" class="chip-x" title="Удалить множитель" aria-label="Удалить множитель"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg></button>';
      if (mm.tip) chip.setAttribute('data-tip', mm.tip);
      chip.querySelector('.chip-x').addEventListener('click', function () {
        t.mults.splice(i, 1);
        save();
        renderChips();
        hideResults();
      });
      /* клик по значению — инлайн-редактирование (число + подсказка) */
      chip.querySelector('.chip-val').addEventListener('click', function () {
        editMult(chip, i);
      });
      $chips.appendChild(chip);
    });
    bindTips();
  }
  /* Вернуть ОДИН чип из режима редактирования в обычный вид (chip-val + chip-x),
     НЕ трогая другие чипы. Нужен, чтобы можно было раскрыть для inline-редактирования
     НЕСКОЛЬКО множителей сразу: галочка «подтвердить» (или Enter) на одном чипе
     сохраняет/сворачивает только его, а остальные остаются раскрытыми.
     (Раньше commit вызывал renderChips() — пересборка ВСЕХ чипов сворачивала
     остальные и теряла их введённые, но несохранённые правки.) */
  function restoreChip(chip, mm) {
    chip.classList.remove('editing');
    chip.innerHTML = '<span class="chip-val" title="Нажмите, чтобы изменить множитель или подсказку">' + esc(mm.v) + '</span>' +
      '<button type="button" class="chip-x" title="Удалить множитель" aria-label="Удалить множитель"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg></button>';
    if (mm.tip) chip.setAttribute('data-tip', mm.tip);
    else chip.removeAttribute('data-tip');
    /* Индекс ищем по ссылке на объект (не по записанному i) — на случай, если
       список изменился, пока чип был в редактировании. */
    function idxOf() {
      var tt = tab();
      for (var k = 0; k < tt.mults.length; k++) { if (tt.mults[k] === mm) return k; }
      return -1;
    }
    chip.querySelector('.chip-x').addEventListener('click', function () {
      var idx = idxOf();
      if (idx !== -1) tab().mults.splice(idx, 1);
      save();
      renderChips();
      hideResults();
    });
    chip.querySelector('.chip-val').addEventListener('click', function () {
      editMult(chip, idxOf());
    });
    /* Подсказка: обработчик на самом чипе живёт (чип не пересоздаётся), data-tip
       обновлён выше. Если чип был создан БЕЗ подсказки (не привязан), а подсказку
       добавили при редактировании — привязываем сейчас. */
    if (mm.tip && !chip.__tipBound) bindTips();
  }
  /* Инлайн-редактирование множителя: значение заменяется двумя полями
     (число + подсказка) и кнопкой «Сохранить» (галочка). Enter — сохранить,
     Escape — отмена (видимой кнопки отмены нет). Изменение значения/подсказки
     сбрасывает результаты (как и любое другое изменение множителей). */
  function editMult(chip, i) {
    if (chip.querySelector('.chip-edit')) return; // уже редактируется
    var t = tab();
    var mm = t.mults[i];
    if (!mm) return;
    /* Если подсказка уже показана (например, курсор на чипе при клике) —
       прячем её: без этого пустой тёмный овал (.tip-pop) остаётся висеть
       над полем редактирования (data-tip ниже снят, текст пустой). */
    hideTip();
    chip.removeAttribute('data-tip');
    /* .editing на чипе — кнопка удаления (.chip-x, корзина) подсвечивается
       КРАСНЫМ на время редактирования: видно, что это удаление, а не отмена.
       Класс снимается при renderChips (chip пересоздаётся). */
    chip.classList.add('editing');
    var valEl = chip.querySelector('.chip-val');
    if (!valEl) return;
    var edit = document.createElement('span');
    edit.className = 'chip-edit';
    var inpV = document.createElement('input');
    inpV.type = 'number';
    inpV.min = '1';
    inpV.step = '1';
    inpV.value = mm.v;
    inpV.className = 'chip-edit-v';
    inpV.title = 'Множитель';
    inpV.setAttribute('inputmode', 'numeric'); // мобильная цифровая клавиатура
    var inpT = document.createElement('input');
    inpT.type = 'text';
    inpT.maxLength = 60;
    inpT.value = mm.tip || '';
    inpT.className = 'chip-edit-tip';
    inpT.placeholder = 'подсказка (необязательно)';
    inpT.title = 'Подсказка к множителю';
    /* inputmode="text" — чтобы после тапа в числовое поле (цифровая
       клавиатура) переход в комментарий переключал её на буквенную
       (на iOS/Android иначе цифровая остаётся висеть). */
    inpT.setAttribute('inputmode', 'text');
    var okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'chip-edit-ok';
    okBtn.innerHTML = '&#10003;';
    okBtn.title = 'Сохранить';
    edit.appendChild(inpV);
    edit.appendChild(inpT);
    edit.appendChild(okBtn);
    chip.replaceChild(edit, valEl);
    inpV.focus();
    inpV.select();
    var done = false;
    function commit(saveIt) {
      if (done) return;
      done = true;
      var v = num(inpV.value);
      if (saveIt && v > 0) {
        mm.v = v;
        mm.tip = inpT.value.trim();
        save();
        hideResults();
      }
      /* Сворачиваем ТОЛЬКО этот чип (restoreChip), не трогая другие раскрытые
         для редактирования: renderChips() пересобрал бы все и потерял чужие
         несохранённые правки. */
      restoreChip(chip, mm);
    }
    okBtn.addEventListener('click', function (e) { e.stopPropagation(); commit(true); });
    inpV.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commit(true); }
      else if (e.key === 'Escape') commit(false);
    });
    inpT.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commit(true); }
      else if (e.key === 'Escape') commit(false);
    });
  }
  /* Добавить введённый в поле "новый множитель" множитель в список.
     Возвращает true если что-то добавлено (и очищает поля). */
  function commitPendingMult() {
    var v = num($newMult.value);
    if (v <= 0) return false;
    var tip = $newMultTip ? $newMultTip.value.trim() : '';
    tab().mults.push({ v: v, tip: tip }); // в порядке добавления, дубли НЕ схлопываем
    $newMult.value = '';
    if ($newMultTip) $newMultTip.value = '';
    return true;
  }
  function addMult() {
    if (commitPendingMult()) {
      save();
      renderChips();
      hideResults();
    }
    $newMult.focus();
  }
  /* ================= подсчёт ================= */
  /*
   * Нужно набрать need = target - already.
   * Доступные "значения множителя": каждое m из списка, и (m + бонус) если бонус задан.
   * Одно действие:  need = x * q  (x — одно значение, q — количество очков).
   * Два действия:   need = a*q1 + b*q2 (a,b — два разных значения, q1,q2 >= 1).
   *   Для каждой пары ищем вариант с минимальным числом очков (q1+q2).
   * Сортировка: сначала одно действие, потом два; внутри группы — по возрастанию очков.
   */
  function computeSolutions(already, target, mults, bonus) {
    var need = target - already;
    var res = { need: need, solutions: [], negative: need < 0, zero: need === 0, total: 0 };
    if (need <= 0) return res;
    var m = mults.slice().sort(function (a, b) { return a.v - b.v; });
    if (!m.length) return res;
    var b = num(bonus);
    var hasBonus = b > 0;
    /* карты "значение -> подпись" и "значение -> подсказка" */
    var termMap = {}, tipMap = {};
    var i, v;
    for (i = 0; i < m.length; i++) {
      v = m[i].v;
      termMap[v] = String(v);
      if (m[i].tip) tipMap[v] = m[i].tip; // подсказка только та, что задана пользователем
    }
    if (hasBonus) {
      for (i = 0; i < m.length; i++) {
        v = m[i].v + b;
        if (!(v in termMap)) {
          termMap[v] = '(' + m[i].v + '+' + b + ')';
          if (m[i].tip) tipMap[v] = m[i].tip; // подсказка бонусного = подсказка базового множителя
        }
      }
    }
    var T = Object.keys(termMap).map(Number).sort(function (a, c) { return a - c; });
    /* --- одно действие (q >= 3: ход менее 3 очков невозможен) --- */
    for (i = 0; i < T.length; i++) {
      v = T[i];
      if (need % v === 0 && need / v >= 3) {
        res.solutions.push({ actions: 1, points: need / v, terms: [{ label: termMap[v], tip: tipMap[v], q: need / v, val: v }] });
      }
    }
    /* --- два действия: для каждой пары (a < b) минимальное число очков --- */
    for (i = 0; i < T.length; i++) {
      for (var j = i + 1; j < T.length; j++) {
        var a = T[i], bb = T[j];
        var found = findMinPoints(need, a, bb);
        if (found) {
          res.solutions.push({
            actions: 2,
            points: found.q1 + found.q2,
            terms: [
              { label: termMap[bb], tip: tipMap[bb], q: found.q2, val: bb }, // сначала больший множитель
              { label: termMap[a], tip: tipMap[a], q: found.q1, val: a }
            ]
          });
        }
      }
    }
    /* --- три действия: первый ход — самый большой множитель (без бонуса)
       И тот же с бонусом (реклама не всегда выгодна — даём расчёт и без неё);
       второй и третий — лучшая двухходовая разбивка оставшейся суммы.
       ВАЖНО: первый ход должен покрывать бОльшую часть суммы — сортируем по
       убыванию покрытия первым ходом (M*q1), а не по общим очкам. --- */
    var Mbase = m[m.length - 1].v; // самый большой базовый множитель
    var firstVals = [Mbase];
    if (hasBonus) firstVals.push(Mbase + b); // и с бонусом
    /* Перебираем q1 СВЕРХУ ВНИЗ (от maxQ1 к 3), т.к. результат сортируется по
       убыванию покрытия (M*q1). Останавливаемся после 20 валидных кандидатов —
       на больших need (напр. 11 111 111 111) это ~20 bestTwo() вызовов вместо
       643 000 (старый перебор снизу вверх зависал браузер на минуты). */
    var threeCand = [];
    var seqs = [];
    for (var fi = 0; fi < firstVals.length; fi++) {
      var Mv = firstVals[fi];
      var mx = Math.floor((need - 6) / Mv);
      if (mx >= 3) seqs.push({ M: Mv, q1: mx });
    }
    var STEP_CAP = 50000;
    var steps = 0;
    while (threeCand.length < 6 && steps < STEP_CAP) {
      var bestIdx = -1, bestCover = -1;
      for (var si = 0; si < seqs.length; si++) {
        if (seqs[si].q1 < 3) continue;
        var cov = seqs[si].M * seqs[si].q1;
        if (cov > bestCover) { bestCover = cov; bestIdx = si; }
      }
      if (bestIdx === -1) break;
      var M = seqs[bestIdx].M;
      var q1 = seqs[bestIdx].q1;
      seqs[bestIdx].q1--;
      steps++;
      var R = need - M * q1;
      if (R < 6) continue;
      /* Запрет повторяющегося множителя: второй и третий ход — НЕ на том
         же M, что первый (bestTwo с excl). Если разбить нельзя — вариант
         пропускается; если таковых нет вообще — блок «Три хода» не
         выводится (см. renderResults). */
      var exclM = {}; exclM[M] = true;
      var bt = bestTwo(R, T, exclM);
      if (bt) {
        threeCand.push({
          points: q1 + bt.points,
          cover: M * q1,
          terms: [
            { label: termMap[M], tip: tipMap[M], q: q1, val: M },
            { label: termMap[bt.b], tip: tipMap[bt.b], q: bt.q2, val: bt.b },
            { label: termMap[bt.a], tip: tipMap[bt.a], q: bt.q1, val: bt.a }
          ]
        });
      }
    }
    /* первый ход покрывает бОльшую часть суммы: сначала варианты с максимальным
       первым ходом (cover = M*q1), при равном покрытии — меньше общих очков */
    threeCand.sort(function (x, y) {
      if (x.cover !== y.cover) return y.cover - x.cover;
      return x.points - y.points;
    });
    res.threeTotal = threeCand.length;
    for (var k = 0; k < threeCand.length && k < 6; k++) {
      threeCand[k].actions = 3;
      res.solutions.push(threeCand[k]);
    }
    res.solutions.sort(function (x, y) {
      if (x.actions !== y.actions) return x.actions - y.actions;   // сначала 1 действие
      if (x.actions === 3) {
        // три хода: первый ход покрывает бОльшую часть суммы (cover = M*q1)
        if (x.cover !== y.cover) return y.cover - x.cover;
        return x.points - y.points;
      }
      if (x.points !== y.points) return x.points - y.points;       // затем по очкам
      // детерминированный тай-брейк: сначала больший множитель, потом меньший
      var x0 = x.terms[0].q * 1000 + x.terms[0].label.length;
      var y0 = y.terms[0].q * 1000 + y.terms[0].label.length;
      if (x0 !== y0) return y0 - x0;
      var x1 = x.terms[1] ? x.terms[1].q : 0;
      var y1 = y.terms[1] ? y.terms[1].q : 0;
      return x1 - y1;
    });
    /* ограничиваем количество вариантов: лимит MAX_RESULTS режем по
       "Два хода" (их может быть много), а "Один ход" и "Три хода"
       сохраняем полностью (у "Три хода" и так не более 20 вариантов).
       Иначе на вкладке с большим числом двухходовых вариантов "Три хода"
       (сортируются в конец списка) срезались бы целиком. */
    var oneSol = [], twoSol = [], threeSol = [];
    for (var si = 0; si < res.solutions.length; si++) {
      var ss = res.solutions[si];
      if (ss.actions === 1) oneSol.push(ss);
      else if (ss.actions === 3) threeSol.push(ss);
      else twoSol.push(ss);
    }
    res.total = oneSol.length + twoSol.length + threeSol.length;
    var keepTwo = Math.max(0, MAX_RESULTS - oneSol.length - threeSol.length);
    if (twoSol.length > keepTwo) twoSol = twoSol.slice(0, keepTwo);
    res.solutions = oneSol.concat(twoSol, threeSol);
    return res;
  }
  /* НОД (алгоритм Евклида) */
  function gcd(x, y) {
    while (y) { var t = x % y; x = y; y = t; }
    return x;
  }
  /* Модулярное обратное: x в [0,m) такое, что a*x ≡ 1 (mod m). null если НОД(a,m)≠1. */
  function modInverse(a, m) {
    a = ((a % m) + m) % m;
    if (m === 1) return 0;
    var t0 = 0, t1 = 1, r0 = m, r1 = a;
    while (r1 !== 0) {
      var q = Math.floor(r0 / r1);
      var nt = t0 - q * t1; t0 = t1; t1 = nt;
      var nr = r0 - q * r1; r0 = r1; r1 = nr;
    }
    if (r0 !== 1) return null;
    return ((t0 % m) + m) % m;
  }
  /* Минимальное q1+q2 при a*q1 + bb*q2 = need, a<bb, q1,q2>=3 (ход менее 3 очков невозможен).
   * Возвращает null если нет. q1+q2 = need/bb + q1*(bb-a)/bb — растёт с q1 (bb>a),
   * поэтому минимум при НАИМЕНЬШЕМ допустимом q1. Решаем диофантово за O(log),
   * без перебора (важно для больших need). */
  function findMinPoints(need, a, bb) {
    var g = gcd(a, bb);
    if (need % g !== 0) return null;
    var a2 = a / g, b2 = bb / g, N = need / g;
    var inv = modInverse(a2 % b2, b2);
    if (inv === null) return null;
    var q1_0 = Math.floor((N * inv) % b2); // q1 ≡ N*inv (mod b2), в [0, b2)
    var q1;
    if (q1_0 >= 3) q1 = q1_0;
    else { var k = Math.ceil((3 - q1_0) / b2); q1 = q1_0 + b2 * k; } // наименьшее q1 >= 3
    var maxQ1 = Math.floor((need - bb * 3) / a); // гарантирует q2 >= 3
    if (q1 > maxQ1) return null;
    var q2 = (need - a * q1) / bb;
    if (q2 < 3) return null;
    return { q1: q1, q2: q2 };
  }
  /* Лучшая двухходовая разбивка суммы R = a*q1 + b*q2 (a<b, q1,q2>=3)
   * по всем парам значений из T: возвращает вариант с минимальным q1+q2.
   * {a, b, q1, q2, points} или null, если разбить нельзя.
   * Оптимизация: b идём от большего к меньшему; нижняя граница очков для
   * пары с b равна ceil(R/b) (т.к. R = a*q1+b*q2 <= b*(q1+q2)). Когда она
   * не меньше найденного минимума — все остальные (меньшие b) только хуже,
   * поэтому прерываемся. */
  function bestTwo(R, T, excl) {
    /* excl — необязательный объект {значение: true}: эти значения НЕ
       использовать для a/b (запрет повторяющегося множителя в «Три хода»:
       второй и третий ход — не тот множитель, что в первом). */
    var best = null;
    for (var bi = T.length - 1; bi >= 1; bi--) {
      var b = T[bi];
      if (excl && excl[b]) continue;
      var lb = Math.ceil(R / b);
      if (best && lb >= best.points) break; // меньшие b дают не меньше очков
      for (var ai = 0; ai < bi; ai++) {
        var a = T[ai];
        if (excl && excl[a]) continue;
        var f = findMinPoints(R, a, b);
        if (f) {
          var pts = f.q1 + f.q2;
          if (!best || pts < best.points) {
            best = { a: a, b: b, q1: f.q1, q2: f.q2, points: pts };
          }
        }
      }
    }
    return best;
  }
  /* Разбиение R = a*q1 + b*q2 (a<b, q1,q2>=3) ТАКОЕ, что q1+q2 в [lo,hi].
     Возвращает разбивку с МИНИМАЛЬНЫМ q1+q2 в диапазоне (меньше общих
     очков) или null. Диофантово за O(log): q1+q2 = R/b + q1*(b-a)/b —
     растёт с q1, поэтому ищем наименьшее допустимое q1. */
  function findSplitEachInRange(R, a, b, lo, hi) {
    var g = gcd(a, b);
    if (R % g !== 0) return null;
    var a2 = a / g, b2 = b / g, N = R / g;
    var inv = modInverse(a2 % b2, b2);
    if (inv === null) return null;
    var q1_0 = Math.floor((N * inv) % b2); // q1 ≡ q1_0 (mod b2)
    /* КАЖДОЕ из q1, q2 в [lo,hi] (не в сумме): lo<=q1<=hi И
       lo<=(R-a*q1)/b<=hi  <=>  (R-hi*b)/a <= q1 <= (R-lo*b)/a */
    var loQ1 = Math.max(lo, Math.ceil((R - hi * b) / a));
    var hiQ1 = Math.min(hi, Math.floor((R - lo * b) / a));
    if (loQ1 > hiQ1) return null;
    var k = Math.ceil((loQ1 - q1_0) / b2);
    var q1 = q1_0 + b2 * k; // наименьшее q1 >= loQ1 с нужным остатком
    if (q1 > hiQ1) return null;
    var q2 = (R - a * q1) / b;
    if (q2 < lo || q2 > hi) return null;
    return { q1: q1, q2: q2 };
  }
  /* Наибольшее q1M >= q1Min такое, что R = need - M*q1M разбивается на
     a*q1 + b*q2, где КАЖДОЕ из q1, q2 в [lo,hi]. Идём сверху вниз от maxQ1:
     первое валидное — это наибольшее q1M (минимум общих очков, т.к. M > b).
     Возвращает {q1M, f} или null. Ограничение на число попыток — защита
     от зависания, если валидного нет. */
  function findBestQ1M(need, M, a, b, q1Min, lo, hi) {
    var maxQ1 = Math.floor((need - 6) / M);
    if (maxQ1 < q1Min) return null;
    var q1M = maxQ1, tries = 0;
    while (q1M >= q1Min && tries < 600) {
      var R = need - M * q1M;
      if (R < 6) break;
      var f = findSplitEachInRange(R, a, b, lo, hi);
      if (f) return { q1M: q1M, f: f };
      q1M--;
      tries++;
    }
    return null;
  }
  /* «Оптимальный подбор» (внутри блока «Три хода»): первый ход — максимальный
     множитель (без бонуса и с бонусом) с достаточно большим числом очков
     (q1 >= 100), а два следующих хода — каждый по 200–500 очков
     (q2, q3 в диапазоне). Второй и третий ходы — на других множителях
     (не повторяют первый). Возвращает до 6 РАЗНЫХ вариантов (по разным
     парам a,b; для каждой пары — вариант с минимальными общими очками).
     Сортировка: сначала меньше общих очков, затем больший множитель. */
  function computeOptimal(need, mults, bonus) {
    var out = [];
    if (need <= 0) return out;
    var m = mults.slice().sort(function (a, b) { return a.v - b.v; });
    if (!m.length) return out;
    var b = num(bonus);
    var hasBonus = b > 0;
    var termMap = {}, tipMap = {};
    var i, v;
    for (i = 0; i < m.length; i++) {
      v = m[i].v;
      termMap[v] = String(v);
      if (m[i].tip) tipMap[v] = m[i].tip;
    }
    if (hasBonus) {
      for (i = 0; i < m.length; i++) {
        v = m[i].v + b;
        if (!(v in termMap)) {
          termMap[v] = '(' + m[i].v + '+' + b + ')';
          if (m[i].tip) tipMap[v] = m[i].tip;
        }
      }
    }
    var T = Object.keys(termMap).map(Number).sort(function (a, c) { return a - c; });
    var Mbase = m[m.length - 1].v;
    var firstVals = [Mbase];
    if (hasBonus) firstVals.push(Mbase + b);
    var Q1_MIN = 100;
    var Q23_MIN = 200, Q23_MAX = 500;
    var seen = {};
    for (var fi = 0; fi < firstVals.length; fi++) {
      var Mv = firstVals[fi];
      var excl = {}; excl[Mv] = true;
      var maxQ1 = Math.floor((need - 6) / Mv);
      if (maxQ1 < Q1_MIN) continue;
      /* Пары (a,b) из T (без Mv), a<b: по убыванию b — крупные множители
         дают меньше общих очков. */
      var pairs = [];
      for (var bi = T.length - 1; bi >= 1 && pairs.length < 15; bi--) {
        var bv = T[bi];
        if (excl[bv]) continue;
        for (var ai = 0; ai < bi; ai++) {
          var av = T[ai];
          if (excl[av]) continue;
          pairs.push({ a: av, b: bv });
        }
      }
      for (var pi = 0; pi < pairs.length; pi++) {
        var p = pairs[pi];
        var r = findBestQ1M(need, Mv, p.a, p.b, Q1_MIN, Q23_MIN, Q23_MAX);
        if (!r) continue;
        var key = Mv + '|' + p.a + '|' + p.b;
        if (seen[key]) continue;
        seen[key] = true;
        out.push({
          actions: 3,
          points: r.q1M + r.f.q1 + r.f.q2,
          terms: [
            { label: termMap[Mv], tip: tipMap[Mv], q: r.q1M, val: Mv },
            { label: termMap[p.b], tip: tipMap[p.b], q: r.f.q2, val: p.b },
            { label: termMap[p.a], tip: tipMap[p.a], q: r.f.q1, val: p.a }
          ]
        });
      }
    }
    out.sort(function (x, y) {
      if (x.points !== y.points) return x.points - y.points;
      return y.terms[0].val - x.terms[0].val;
    });
    return out.slice(0, 6);
  }
  /* ================= экспериментальный режим «перелёт» =================
   * Ситуация: пользователь набирает P очков на поле (ДО умножения на
   * множитель). Множитель M ПОДБИРАЕТСЯ так, чтобы P*M не превышало остаток.
   * Чтобы смена засчиталась, он делает ещё ОДИН ход с тем же M. Дальше
   * остаток добирается одним или двумя ходами на других значениях.
   * Итого 2/3/4 хода: [совершенный M*P] [M*q1] [a*q2] [b*q3].
   *
   * Все ходы (включая совершенный M*P) в сумме закрывают остаток
   * need = target - already (как в основном подсчёте):
   *   M*P + M*q1 + a*q2 + b*q3 = need,  все q >= 3.
   *   R = need - M*P  (остаток после совершенного хода),
   *   M*q1 + a*q2 + b*q3 = R.
   * Если для ВСЕХ M выполняется P*M > need — res.overAll = true (любой ход
   * перелетает, вариантов нет). Цель: минимальное общее число очков (P + q1 + q2 + q3).
   *
   * Подбор диофантово (O(log) на пару, findMinPoints/bestTwo) + ограниченный
   * перебор q1 сверху вниз со стопом — как в «Три хода», иначе на больших
   * need зависает браузер. */
  function computeOvershoot(already, target, mults, bonus, P, withBonus) {
    var need = target - already;
    var res = { need: need, P: P, solutions: [], total: 0, overAll: false, noMult: false };
    if (P < 3) return res; // ход короче 3 очков невозможен
    if (need <= 0) return res; // остатка нет — перелёт невозможен
    var m = mults.slice().sort(function (a, b) { return a.v - b.v; });
    if (!m.length) { res.noMult = true; return res; }
    var b = num(bonus);
    var hasBonus = b > 0;
    /* withBonus — галочка «первый ход совершался с бонусом за рекламу»:
       первый (и обязательный второй) ход M*P/M*q1 — на БОНУСНОМ множителе
       (m+b), если галочка стоит, или на БАЗОВОМ (m), если нет. Остальные
       ходы (a, b) — как раньше, на любых значениях. */
    var firstMSet = {};
    var i, v;
    if (withBonus) {
      for (i = 0; i < m.length; i++) firstMSet[m[i].v + b] = true;
    } else {
      for (i = 0; i < m.length; i++) firstMSet[m[i].v] = true;
    }
    /* карты "значение -> подпись/подсказка" (те же, что в computeSolutions) */
    var termMap = {}, tipMap = {};
    for (i = 0; i < m.length; i++) {
      v = m[i].v;
      termMap[v] = String(v);
      if (m[i].tip) tipMap[v] = m[i].tip;
    }
    if (hasBonus) {
      for (i = 0; i < m.length; i++) {
        v = m[i].v + b;
        if (!(v in termMap)) {
          termMap[v] = '(' + m[i].v + '+' + b + ')';
          if (m[i].tip) tipMap[v] = m[i].tip;
        }
      }
    }
    var T = Object.keys(termMap).map(Number).sort(function (a, c) { return a - c; });
    /* Для каждого значения M (множитель или множитель+бонус): первый ход = M*P.
       Если M*P > need — этот M перелетает (ходов по нему нет).
       Остаток R = need - M*P закрывают 1-2 доп. хода: обязательный второй
       ход на том же M и ещё 1-2 хода на других значениях. */
    var anyFits = false;
    for (i = 0; i < T.length; i++) {
      var M2 = T[i];
      if (!firstMSet[M2]) continue; // только базовый или только бонусный M (галочка)
      var gained = M2 * P;
      if (gained > need) continue;
      anyFits = true;
      var R = need - gained;
      /* --- 2 хода: M*P + M*q1 = need, т.е. M*q1 = R --- */
      if (R % M2 === 0) {
        var q1a = R / M2;
        if (q1a >= 3) {
          res.solutions.push({
            actions: 2, points: P + q1a,
            terms: [
              { label: termMap[M2], tip: tipMap[M2], q: P, val: M2, done: true },
              { label: termMap[M2], tip: tipMap[M2], q: q1a, val: M2 }
            ]
          });
        }
      }
      /* --- 3 хода: M*P + M*q1 + a*q2 = need, т.е. M*q1 + a*q2 = R --- */
      if (R >= 6) {
        for (var ai = 0; ai < T.length; ai++) {
          var a3 = T[ai];
          if (a3 === M2) continue;
          var f3 = findMinPoints(R, Math.min(M2, a3), Math.max(M2, a3));
          if (!f3) continue;
          var q1b = f3.q1, q2b = f3.q2;
          if (M2 > a3) { var t3 = q1b; q1b = q2b; q2b = t3; } // q1 — к M, q2 — к a
          if (q1b < 3 || q2b < 3) continue;
          res.solutions.push({
            actions: 3, points: P + q1b + q2b,
            terms: [
              { label: termMap[M2], tip: tipMap[M2], q: P, val: M2, done: true },
              { label: termMap[M2], tip: tipMap[M2], q: q1b, val: M2 },
              { label: termMap[a3], tip: tipMap[a3], q: q2b, val: a3 }
            ]
          });
        }
      }
      /* --- 4 хода: M*P + M*q1 + a*q2 + b*q3 = need, т.е. M*q1 + a*q2 + b*q3 = R.
         Ищем q1 с ОБОИХ КОНЦОВ диапазона [3, maxQ1]: сверху вниз — выгодно,
         когда M — большой множитель (больше очков на M = меньше общих);
         снизу вверх — выгодно, когда M — маленький (остаток закрывают
         большие a,b, и q1 лучше минимальный). Общее число очков
         P+q1+q2+q3 — (приблизительно) линейная функция q1, её минимум всегда
         на одном из концов, поэтому оба конца покрывают оптимум. Берём первые
         5 валидных с каждого конца; глобально сортируем по очкам. */
      if (R >= 9) {
        var maxQ1 = Math.floor((R - 6) / M2); // q1>=3 + минимум a,b (>=6)
        if (maxQ1 >= 3) {
          var seen4 = {};
          var perM = 0, tries = 0, q1c, Rr4, bt4;
          /* сверху вниз */
          for (q1c = maxQ1; q1c >= 3 && perM < 5 && tries < 40; q1c--, tries++) {
            Rr4 = R - M2 * q1c;
            if (Rr4 < 6) break;
            bt4 = bestTwo(Rr4, T);
            if (!bt4 || seen4[q1c]) continue;
            seen4[q1c] = true;
            perM++;
            res.solutions.push({
              actions: 4, points: P + q1c + bt4.points,
              terms: [
                { label: termMap[M2], tip: tipMap[M2], q: P, val: M2, done: true },
                { label: termMap[M2], tip: tipMap[M2], q: q1c, val: M2 },
                { label: termMap[bt4.b], tip: tipMap[bt4.b], q: bt4.q2, val: bt4.b },
                { label: termMap[bt4.a], tip: tipMap[bt4.a], q: bt4.q1, val: bt4.a }
              ]
            });
          }
          /* снизу вверх */
          perM = 0;
          tries = 0;
          for (q1c = 3; q1c <= maxQ1 && perM < 5 && tries < 40; q1c++, tries++) {
            Rr4 = R - M2 * q1c;
            if (Rr4 < 6) break;
            bt4 = bestTwo(Rr4, T);
            if (!bt4 || seen4[q1c]) continue;
            seen4[q1c] = true;
            perM++;
            res.solutions.push({
              actions: 4, points: P + q1c + bt4.points,
              terms: [
                { label: termMap[M2], tip: tipMap[M2], q: P, val: M2, done: true },
                { label: termMap[M2], tip: tipMap[M2], q: q1c, val: M2 },
                { label: termMap[bt4.b], tip: tipMap[bt4.b], q: bt4.q2, val: bt4.b },
                { label: termMap[bt4.a], tip: tipMap[bt4.a], q: bt4.q1, val: bt4.a }
              ]
            });
          }
        }
      }
    }
    res.overAll = !anyFits; // ни один множитель не влезает — любой ход перелетает
    /* Вывод: ВСЕ 2-ходовые + лучшие 5 трёхходовых + лучшие 5 четырёхходовых.
       (Глобальный топ-10 вытеснялся 3-ходовыми, и 4-ходовые — с меньшим общим
       числом очков — оставались невидимыми.) Сортировка: сначала меньше ходов,
       потом меньше очков, затем больший множитель совершенного хода. */
    res.solutions.sort(function (x, y) {
      if (x.actions !== y.actions) return x.actions - y.actions;
      if (x.points !== y.points) return x.points - y.points;
      return (y.terms[0].val || 0) - (x.terms[0].val || 0);
    });
    /* Группируем: 2-ходовые — ВСЕ, 3-ходовые — до 5, 4-ходовые — до 5.
       (Раньше slice(0,10) по не-4-ходовым при отсутствии 2-ходовых пропускал
       до 10 трёхходовых — теперь лимит 5 на группу.) */
    var two = [], three = [], out4 = [];
    for (var oi = 0; oi < res.solutions.length; oi++) {
      var sg = res.solutions[oi];
      if (sg.actions === 2) two.push(sg);
      else if (sg.actions === 3 && three.length < 5) three.push(sg);
      else if (sg.actions === 4 && out4.length < 5) out4.push(sg);
    }
    res.total = res.solutions.length;
    res.solutions = two.concat(three).concat(out4);
    return res;
  }
  /* ================= вывод результатов ================= */
  function termHtml(t) {
    var label = t.label;
    var p = label.indexOf('+');
    /* data-tip — ТОЛЬКО на множителе (.m), а не на всей ячейке .term:
       подсказка появляется при тапе по множителю, а не в любом месте строки. */
    var tipAttr = t.tip ? ' data-tip="' + esc(t.tip) + '"' : '';
    var mHtml;
    if (p !== -1) {
      /* (m+b): на узком экране перенос строки начинается со знака "+" */
      mHtml = '<span class="m"' + tipAttr + '>' + esc(label.slice(0, p)) +
        '<span class="m-brk">' + esc(label.slice(p)) + '</span></span>';
    } else {
      mHtml = '<span class="m"' + tipAttr + '>' + esc(label) + '</span>';
    }
    /* .tq — "× q" в отдельном span: в двух действиях переносится на 2-ю строку.
       calc.php (расширенная версия): после хода добавляем подсчитанные очки этого хода
       «= M×q» (t.val — числовой множитель, t.q — очки) в .term-score
       (мельче и серым, см. <style> в calc.php). */
    var score = (t.val != null ? t.val : 0) * t.q;
    return mHtml + '<span class="tq">&thinsp;&times;&thinsp;<span class="c">' + t.q + '</span></span>' +
      '<span class="term-score">&thinsp;=&thinsp;' + groupNum(score) + '</span>';
  }
  function variantRow(s) {
    /* .two — два действия: "× q" каждого действия переносится на вторую строку.
       .three — три действия: три термина в три колонки, "× q" тоже на 2-ю строку.
       .row-copy-btn — маленькая квадратная кнопка копирования хода в конце строки. */
    var cls = 'variant-row' + (s.actions === 2 ? ' two' : s.actions === 3 ? ' three' : '');
    var h = '<div class="' + cls + '">';
    for (var i = 0; i < s.terms.length; i++) {
      /* подсказка (data-tip) — на множителе .m внутри termHtml, а НЕ на .term:
         тап по множителю показывает подсказку, тап по «× q» / пустому месту — нет */
      h += '<div class="term">' + termHtml(s.terms[i]) + '</div>';
    }
    h += '<button type="button" class="row-copy-btn" title="Копировать ход" aria-label="Копировать ход строки в буфер обмена"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>';
    h += '</div>';
    return h;
  }
  function renderResults(list, t, res) {
    $results.classList.remove('hidden');
    var need = res.need;
    /* .over-trigger — ВИДИМАЯ кнопка-самолётик ПОСЛЕ надписи «Результаты»:
       открывает экспериментальный режим «перелёт». Иконка «send» (бумажный
       самолётик). Надпись «Результаты» сама некликабельна. */
    var html = '<h2 class="results-h">Результаты' +
      '<button type="button" class="over-trigger" title="Перелёт" aria-label="Перелёт">' +
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"></path><path d="M22 2 15 22 11 13 2 9 22 2"></path></svg>' +
      '</button>' +
      '<button type="button" class="cheat-trigger" title="Шпаргалка" aria-label="Шпаргалка">' +
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>' +
      '</button></h2>';
    /* calc.php (расширенная версия): разделители тысяч (\u00A0) в «Уже набрано»/«Нужно набрать»/«Осталось» */
    html += '<p class="summary">Уже набрано: <span class="c">' + groupNum(t.already) +
      '</span> &middot; Нужно набрать: <span class="c">' + groupNum(t.target) +
      '</span> &middot; Осталось: <span class="c">' + groupNum(need) + '</span></p>';
    if (res.negative) {
      html += '<p class="empty-note">Уже набрано больше, чем нужно: дополнительных действий не требуется.</p>';
    } else if (res.zero) {
      html += '<p class="empty-note">Нужная сумма уже набрана, делать ничего не нужно.</p>';
    } else if (!t.mults.length) {
      html += '<p class="empty-note">Добавьте хотя бы один множитель, чтобы получить варианты.</p>';
    } else if (!list.length) {
      html += '<p class="empty-note">Оставшуюся сумму нельзя набрать одним, двумя или тремя действиями из имеющихся множителей.</p>';
    } else {
      var one = [], two = [], three = [];
      list.forEach(function (s) {
        if (s.actions === 1) one.push(s);
        else if (s.actions === 2) two.push(s);
        else three.push(s);
      });
      /* 1) "Один ход" — выводится первым, если такой вариант есть */
      if (one.length) {
        html += '<div class="group-title">Один ход</div>' + one.map(variantRow).join('');
      }
      /* 2) "Три хода" — первый ход с максимальным множителем,
         второй и третий подбирают оставшуюся сумму.
         Список свёрнут: показаны первые 2 (с минимальным числом очков),
         остальные — за одной кнопкой "Развернуть"/"Свернуть". */
      /* «Три хода»: до 6 обычных (по убыванию покрытия первым ходом) + до 6
         «оптимальных» (первый ход — максимальный множитель с большим числом
         очков, два следующих — каждый по 200–500 очков). В сумме до 12;
         показаны первые 2, остальные — за кнопкой «Показать еще». Подзаголовок
         «Оптимальный подбор» убран — варианты просто добавлены к списку. */
      var opt = res.optimal || [];
      var allThree = three.concat(opt);
      if (allThree.length) {
        var shown = allThree.slice(0, 2);
        var hidden = allThree.slice(2);
        /* блок "Три хода": по умолчанию показаны первые 2 варианта.
           Если их больше — нижняя кнопка "Показать еще" (показывает
           остальные); после разворачивания в заголовке появляется верхняя
           кнопка "Свернуть", а нижняя тоже становится "Свернуть" — обе
           только скрывают остальные (сворачивают до 2), НЕ весь блок.
           Если вариантов 2 и меньше — кнопок нет вовсе. */
        html += '<div class="three-block">';
        html += '<div class="three-head"><div class="group-title" style="margin:0">Три хода</div>' +
          (hidden.length ? '<button type="button" class="btn btn-small three-toggle three-toggle-top hidden" aria-expanded="false">Свернуть</button>' : '') +
          '</div>';
        html += '<div class="three-body">';
        html += shown.map(variantRow).join('');
        if (hidden.length) {
          html += '<div class="three-more" style="display:none">' + hidden.map(variantRow).join('') + '</div>';
          html += '<button type="button" class="btn btn-small three-toggle three-toggle-bottom" aria-expanded="false">Показать еще</button>';
        }
        html += '</div>';
        html += '</div>';
      }
      /* 3) "Два хода" — ВСЕ двухходовые варианты по возрастанию очков */
      if (two.length) {
        html += '<div class="group-title">Два хода</div>' + two.map(variantRow).join('');
        if (res.total > list.length) {
          html += '<p class="empty-note">Показаны не все двухходовые варианты: ' + two.length + ' из ' + res.total + ' (лимит ' + MAX_RESULTS + ' на все варианты). «Один ход» и «Три хода» показаны полностью. Уменьшите список множителей, чтобы увидеть остальные.</p>';
        }
      }
    }
    $results.innerHTML = html;
    bindTips();
  }
  function hideResults() {
    tab().results = [];
    $results.classList.add('hidden');
    $results.innerHTML = '';
    hideTip();
    save();
  }
  function showSavedResults() {
    var t = tab();
    if (t.results && t.results.length) {
      $results.classList.remove('hidden');
      /* «Оптимальный подбор» пересчитываем из сохранённых данных
         (не храним в t.results). */
      var need = t.target - t.already;
      renderResults(t.results, t, {
        need: need, negative: false, zero: false,
        optimal: computeOptimal(need, t.mults, t.bonus)
      });
    } else {
      $results.classList.add('hidden');
      $results.innerHTML = '';
    }
  }
  /* ================= всплывающая подсказка (data-tip) =================
   * Нативный title не работает на тач-экранах (нет ховера), поэтому
   * подсказка — свой элемент: на десктопе показ при наведении,
   * на смартфоне — по тапу (повторный тап / тап в другое место — скрыть). */
  var tipEl = null;
  var tipPinned = false; // true = показана по тапу/клику, остаётся до повторного тапа
  var tipShownAt = 0; // время последнего показа (для защиты от микро-прокрутки на тач)
  function hideTip() {
    tipPinned = false;
    if (tipEl && tipEl.parentNode) tipEl.parentNode.removeChild(tipEl);
    tipEl = null;
  }
  function placeTip(target, text) {
    /* Пустой/отсутствующий текст — не показываем (иначе виден пустой
       тёмный овал, например, при редактировании множителя без подсказки). */
    if (text === null || text === undefined || String(text).trim() === '') return;
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.className = 'tip-pop';
      document.body.appendChild(tipEl);
    }
    tipShownAt = Date.now();
    tipEl.__target = target;
    tipEl.textContent = text;
    tipEl.style.visibility = 'hidden';
    tipEl.classList.add('show');
    var r = target.getBoundingClientRect();
    var tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
    var left = Math.max(8, Math.min(r.left + r.width / 2 - tw / 2, window.innerWidth - tw - 8));
    var top = r.top - th - 8;
    if (top < 8) top = r.bottom + 8; // если сверху не хватает места — показывать снизу
    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
    tipEl.style.visibility = '';
  }
  function bindTips() {
    /* data-tip — на множителе .m (в строках результата) и на чипе .chip.
       НЕ на всей ячейке .term: подсказка появляется только при тапе по
       множителю, а не в любом месте строки. */
    var els = document.querySelectorAll('.m[data-tip], .chip[data-tip]');
    for (var i = 0; i < els.length; i++) {
      /* ВАЖНО: IIFE захватывает el по значению. Без неё `var el` из цикла
         к моменту клика указывал бы на ПОСЛЕДНИЙ элемент — клик по множителю
         подсвечивал бы чужую строку (баг «верхние строки не выделяются»). */
      (function (el) {
        if (el.__tipBound) return;
        el.__tipBound = true;
        /* ховер (десктоп): показываем, если не закреплена кликом */
        el.addEventListener('mouseenter', function (e) {
          if (!tipPinned) placeTip(e.currentTarget, e.currentTarget.getAttribute('data-tip'));
        });
        /* уход курсора (десктоп): скрываем, если не закреплена */
        el.addEventListener('mouseleave', function () {
          if (!tipPinned) hideTip();
        });
        /* тап/клик по множителю: закрепить (показать и удержать) или снять
           закрепление. Работает при любом порядке синтетических событий на
           тач-устройствах. Клик ТАКЖЕ подсвечивает строку (выделение, без
           копирования) — stopPropagation ниже не даёт дублировать, а selectRow
           вызываем сами. Копирование — отдельной кнопкой в строке.
           ВАЖНО: selectRow, а не toggle — повторный тап по той же строке
           (ради подсказки) НЕ должен снимать выделение. */
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          if (tipPinned && tipEl && tipEl.__target === e.currentTarget) {
            hideTip(); // повторный тап по тому же — скрыть
          } else {
            tipPinned = true;
            placeTip(e.currentTarget, e.currentTarget.getAttribute('data-tip'));
          }
          /* .m лежит внутри .term внутри .variant-row — строка ищется вверх */
          var row = el.closest ? el.closest('.variant-row') : null;
          if (row) {
            /* Выделение scope-aware: строки модалки «перелёт» (.over-row)
               выделяем selectOverRow (снимает .selected внутри #over-results),
               остальные — selectRow (снимает внутри #results). Иначе тап по
               множителю в модалке шёл бы через selectRow, который НЕ снимает
               выделение с предыдущих строк модалки — накапливалось несколько
               выделенных строк. */
            if (row.classList.contains('over-row')) selectOverRow(row);
            else selectRow(row);
          }
        });
      })(els[i]);
    }
  }
  /* тап в другое место / прокрутка / ресайз — скрывают подсказку.
     На тач-устройствах после тапа возможна микро-прокрутка (rubber-band) —
     не даём ей мгновенно скрыть только что показанную подсказку. */
  document.addEventListener('click', hideTip);
  document.addEventListener('scroll', function () {
    if (Date.now() - tipShownAt < 400) return;
    hideTip();
  }, true);
  window.addEventListener('resize', hideTip);
  /* ================= события ================= */
  $form.addEventListener('submit', function (e) {
    e.preventDefault();
    /* если в поле "новый множитель" введено значение, но оно ещё не добавлено
       в список — добавляем его перед подсчётом */
    if (commitPendingMult()) {
      renderChips();
    }
    readForm();
    var t = tab();
    save();
    var res = computeSolutions(t.already, t.target, t.mults, t.bonus);
    /* «Оптимальный подбор» — пересчитывается из сохранённых данных в
       showSavedResults (отдельно от res.solutions). */
    res.optimal = computeOptimal(res.need, t.mults, t.bonus);
    t.results = res.solutions;
    save();
    renderResults(res.solutions, t, res);
  });
  /* Кнопки в блоке "Три хода" (только если вариантов больше 2), синхронно:
     НИЖНЯЯ (.three-toggle-bottom) — "Показать еще"/"Свернуть": показывает/скрывает
     ОСТАЛЬНЫЕ варианты (по умолчанию показаны первые 2); ВЕРХНЯЯ (.three-toggle-top)
     — "Свернуть": видна ТОЛЬКО пока остальные варианты показаны, скрывает их
     (сворачивает до 2, НЕ весь блок). Кнопки не сворачивают блок целиком.
     .three-more прячем прямым inline-стилем (работает и при устаревшем кэше CSS). */
  function syncThree(block) {
    var more = block.querySelector('.three-more');
    var bottom = block.querySelector('.three-toggle-bottom');
    var top = block.querySelector('.three-toggle-top');
    var moreOpen = more && more.style.display !== 'none';
    if (bottom) {
      bottom.textContent = moreOpen ? 'Свернуть' : 'Показать еще';
      bottom.setAttribute('aria-expanded', moreOpen ? 'true' : 'false');
    }
    if (top) {
      top.classList.toggle('hidden', !moreOpen);
      top.setAttribute('aria-expanded', moreOpen ? 'true' : 'false');
    }
  }
  $results.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.three-toggle') : null;
    if (!btn) return;
    var block = btn.closest('.three-block');
    if (!block) return;
    /* обе кнопки: показать/скрыть остальные варианты (свернуть до 2) */
    var more = block.querySelector('.three-more');
    if (more) more.style.display = more.style.display === 'none' ? '' : 'none';
    syncThree(block);
  });
  /* Текст хода строки: ТОЛЬКО действия, без "= сумма":
     "131 × 10" (один ход), "131 × 5 + 7 × 8" (2/3 хода).
     Значения читаются из DOM (.m — множитель, .c — число очков). */
  function rowActionsText(row) {
    var terms = row.querySelectorAll('.term');
    var labels = [];
    for (var i = 0; i < terms.length; i++) {
      var mEl = terms[i].querySelector('.m');
      var cEl = terms[i].querySelector('.c');
      var m = mEl ? mEl.textContent.trim() : '';
      var q = cEl ? parseInt(cEl.textContent, 10) : NaN;
      if (m && !isNaN(q)) labels.push(m + ' × ' + q);
    }
    return labels.join(' + ');
  }
  /* Подсветить строку (.selected) — БЕЗ копирования (копирование вынесено
     на отдельную кнопку .row-copy-btn в конце строки). Подсветка остаётся
     до клика по другой строке (не следует за курсором — у .variant-row нет
     :hover-подсветки). Подсказку прячем только если она чужой строки;
     если своей — оставляем (клик по термину её показывает). */
  function selectRow(row) {
    var prev = $results.querySelector('.variant-row.selected');
    if (prev && prev !== row) prev.classList.remove('selected');
    row.classList.add('selected');
    if (tipEl && tipEl.__target) {
      var tipRow = tipEl.__target.closest ? tipEl.__target.closest('.variant-row') : null;
      if (tipRow && tipRow !== row) hideTip();
    }
  }
  /* Выделение строки ВНУТРИ модалки «перелёт» (аналог selectRow, но снимает
     .selected внутри #over-results, а не #results). Одна выбранная строка:
     тап по другой снимает предыдущую; повторный тап по той же — не снимает. */
  function selectOverRow(row) {
    if (!$overResults) return;
    var prev = $overResults.querySelector('.over-row.selected');
    if (prev && prev !== row) prev.classList.remove('selected');
    row.classList.add('selected');
  }
  /* Повторный клик/тап по УЖЕ выделенной строке НЕ снимает выделение:
     подсветка остаётся, пока пользователь не кликнет по ДРУГОЙ строке
     (selectRow снимает выделение с предыдущей). Так тап по термину ради
     подсказки не сбрасывает выделение. */
  /* Копирование хода строки в буфер (кнопка .row-copy-btn): только действия,
     без "= сумма". */
  function copyRow(row) {
    var text = rowActionsText(row);
    if (!text) return;
    copyText(text).then(function (ok) {
      showToast(ok ? 'Скопировано: ' + text : 'Не удалось скопировать в буфер', ok ? 'ok' : 'err');
    });
  }
  /* Клик по строке результата — ТОЛЬКО подсветка (выделение). Копирование —
     отдельной кнопкой .row-copy-btn в конце строки (не по клику на строку).
     Повторный клик по той же строке — выделение НЕ снимает (selectRow). */
  $results.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var copyBtn = t.closest('.row-copy-btn');
    if (copyBtn) {
      var cRow = copyBtn.closest('.variant-row');
      if (cRow) copyRow(cRow);
      return;
    }
    var row = t.closest('.variant-row');
    if (!row) return;
    selectRow(row);
  });
  [$already, $target, $bonus].forEach(function (el) {
    el.addEventListener('input', function () {
      readForm();
      save();
      hideResults();
    });
  });
  /* При фокусе на "Уже набрано"/"Нужно набрать" — если там 0, очищаем поле */
  [$already, $target].forEach(function (el) {
    el.addEventListener('focus', function () {
      if (num(el.value) === 0) el.value = '';
    });
  });

  /* Кнопка "Вставить из буфера" (квадратная, слева от поля): по клику читает
     буфер обмена (Clipboard API, работает по https) и вставляет число в поле.
     ok/err — короткая цветовая вспышка: зелёная — вставлено,
     красная — буфер пуст или недоступен (нет разрешения / http). */
  function flashBtn(btn, cls) {
    btn.classList.add(cls);
    setTimeout(function () { btn.classList.remove(cls); }, 900);
  }
  /* Всплывающее уведомление (toast) внизу по центру; само скрывается.
     cls: 'ok' — зелёное, 'err' — красное, без — тёмное. */
  function showToast(msg, cls) {
    var t = document.createElement('div');
    t.className = 'toast' + (cls ? ' ' + cls : '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('show'); }, 10);
    setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300);
    }, 2500);
  }
  function doPaste(btn, el) {
    var cb = navigator.clipboard;
    if (!cb || !cb.readText) { flashBtn(btn, 'err'); return; }
    cb.readText().then(function (t) {
      var txt = String(t || '').trim();
      if (txt === '') { flashBtn(btn, 'err'); return; }
      el.focus();
      if (el.tagName === 'TEXTAREA') {
        /* текстовое поле модалки: вставляем как есть (числа и разделители) */
        el.value = txt;
      } else {
        /* числовое поле: вставляем число, если в буфере число */
        var numv = parseInt(txt, 10);
        el.value = isNaN(numv) ? txt : numv;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      flashBtn(btn, 'ok');
    }, function () { flashBtn(btn, 'err'); });
  }
  /* Копировать все множители текущей вкладки в буфер (по одному в строке).
     Clipboard API по https; фолбэк — document.execCommand('copy') в
     временном textarea (работает и по http, но только в ответ на клик). */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () {
        return copyTextFallback(text);
      });
    }
    return Promise.resolve(copyTextFallback(text));
  }
  function copyTextFallback(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    if (ta.parentNode) ta.parentNode.removeChild(ta);
    return ok;
  }
  if ($btnCopyMults) {
    $btnCopyMults.addEventListener('click', function () {
      var t = tab();
      if (!t.mults.length) {
        showToast('Множители не добавлены — копировать нечего', 'err');
        return;
      }
      /* Формат: по множителю в строке, подсказка — через двоеточие.
         Такой список можно вставить обратно через "Добавить список множителей". */
      var text = t.mults.map(function (m) {
        return m.v + (m.tip ? ':' + m.tip : '');
      }).join('\n');
      copyText(text).then(function (ok) {
        flashBtn($btnCopyMults, ok ? 'ok' : 'err');
        if (ok) {
          showToast('Скопировано множителей: ' + t.mults.length, 'ok');
        } else {
          showToast('Не удалось скопировать в буфер', 'err');
        }
      });
    });
  }
  /* Модалка "Добавить список множителей": открывается кнопкой,
     закрывается — крестиком / "Отмена" / Escape / кликом по затемнению.
     "Добавить" разбирает числа (запятые, пробелы, переносы строк) и
     добавляет их в список в порядке ввода (дубли не схлопываются). */
  function openListModal() {
    if (!$modalList) return;
    $listInput.value = '';
    $modalList.classList.remove('hidden');
    $listInput.focus();
  }
  function closeListModal() {
    if (!$modalList) return;
    $modalList.classList.add('hidden');
  }
  /* Разбор списка множителей. Числа разделяются запятыми/точкой с запятой/
     пробелами/переносами; подсказка — через двоеточие после числа
     ("131: бонус за рекламу"). Возвращает массив {v, tip}. */
  function parseMultList(text) {
    var out = [];
    String(text).split(/[\s,;]+/).forEach(function (p) {
      if (p === '') return;
      var c = p.indexOf(':');
      var numPart = c === -1 ? p : p.slice(0, c);
      var tip = c === -1 ? '' : p.slice(c + 1).trim();
      var v = parseInt(numPart, 10);
      if (!isNaN(v) && v > 0) out.push({ v: v, tip: tip });
    });
    return out;
  }
  if ($btnAddList) {
    $btnAddList.addEventListener('click', openListModal);
    $btnModalClose.addEventListener('click', closeListModal);
    $btnModalCancel.addEventListener('click', closeListModal);
    $modalList.addEventListener('click', function (e) {
      if (e.target === $modalList) closeListModal(); // клик по затемнению
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$modalList.classList.contains('hidden')) closeListModal();
    });
    $btnModalAdd.addEventListener('click', function () {
      var vals = parseMultList($listInput.value);
      if (vals.length) {
        var t = tab();
        for (var i = 0; i < vals.length; i++) t.mults.push({ v: vals[i].v, tip: vals[i].tip });
        save();
        renderChips();
        hideResults();
        showToast('Добавлено множителей: ' + vals.length, 'ok');
      } else {
        showToast('Не найдено ни одного числа — проверьте формат', 'err');
      }
      closeListModal();
    });
    $listInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        $btnModalAdd.click();
      }
    });
  }
  /* "Экспорт данных": скачивает всё состояние (вкладки, множители с
     подсказками, параметры, результаты) в JSON-файл — для переноса на
     другой адрес/устройство (импорт — кнопкой "Импорт данных"). */
  function downloadFile(name, text) {
    var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    if (a.download === undefined) {
      /* очень старые браузеры: без атрибута download — откроем в новой вкладке */
      window.open(URL.createObjectURL(blob));
      return false;
    }
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(a.href);
    }, 500);
    return true;
  }
  if ($btnExport) {
    $btnExport.addEventListener('click', openExportModal);
  }
  /* Модалка "Экспорт данных": два способа — «В файл» (скачать
     anchovy-calc-data.json) и «В текст» (JSON в поле, копировать в буфер).
     JSON строится один раз при открытии (readForm() подхватывает последние
     введённые параметры) и показывается в текстовом поле. */
  function exportJson() {
    readForm();
    return JSON.stringify(state, null, 2);
  }
  function openExportModal() {
    if (!$modalExport) return;
    $exportInput.value = exportJson();
    setModalTab('export', 'file');
    $modalExport.classList.remove('hidden');
  }
  function closeExportModal() {
    if (!$modalExport) return;
    $modalExport.classList.add('hidden');
  }
  if ($modalExport) {
    $btnExportClose.addEventListener('click', closeExportModal);
    $btnExportCancel.addEventListener('click', closeExportModal);
    $modalExport.addEventListener('click', function (e) {
      if (e.target === $modalExport) closeExportModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$modalExport.classList.contains('hidden')) closeExportModal();
    });
    $btnExportDl.addEventListener('click', function () {
      var ok = downloadFile('anchovy-calc-data.json', exportJson());
      showToast(ok ? 'Файл экспорта скачан (вкладок: ' + state.tabs.length + ')' : 'Не удалось скачать файл', ok ? 'ok' : 'err');
    });
    $btnExportCopy.addEventListener('click', function () {
      copyText($exportInput.value).then(function (ok) {
        flashBtn($btnExportCopy, ok ? 'ok' : 'err');
        if (ok) showToast('Данные скопированы в буфер', 'ok');
        else showToast('Не удалось скопировать в буфер', 'err');
      });
    });
    bindModalTabs('export');
  }
  /* Модалка "Импорт данных": восстановление всего состояния (вкладки,
     множители с подсказками, параметры, результаты) из вставленного JSON —
     ключ localStorage "anchovy-calc-v1". Нужно, например, после переезда
     сайта на новый адрес (localStorage привязан к адресу и не переезжает).
     Текущее состояние заменяется импортированным. */
  function openImportModal() {
    if (!$modalImport) return;
    $importInput.value = '';
    if ($importFile) $importFile.value = '';
    if ($importFileName) $importFileName.textContent = 'Файл не выбран';
    /* режим по умолчанию — «Перезаписать» */
    for (var mi = 0; mi < $importModeRadios.length; mi++) {
      $importModeRadios[mi].checked = $importModeRadios[mi].value === 'replace';
    }
    setModalTab('import', 'text');
    $modalImport.classList.remove('hidden');
    $importInput.focus();
  }
  function closeImportModal() {
    if (!$modalImport) return;
    $modalImport.classList.add('hidden');
  }
  /* Выбор файла для импорта: читаем сразу (FileReader), текст держим в
     скрытом textarea import-input — кнопка «Импортировать» не знает,
     какой источник активен, и всегда разбирает его. */
  function onImportFileChange() {
    var f = $importFile && $importFile.files && $importFile.files[0];
    if (!f) {
      $importInput.value = '';
      if ($importFileName) $importFileName.textContent = 'Файл не выбран';
      return;
    }
    if ($importFileName) $importFileName.textContent = f.name;
    var reader = new FileReader();
    reader.onload = function () {
      $importInput.value = String(reader.result || '');
      showToast('Файл прочитан: ' + f.name, 'ok');
    };
    reader.onerror = function () {
      showToast('Не удалось прочитать файл', 'err');
    };
    reader.readAsText(f);
  }
  if ($btnImport) {
    $btnImport.addEventListener('click', openImportModal);
    $btnImportClose.addEventListener('click', closeImportModal);
    $btnImportCancel.addEventListener('click', closeImportModal);
    $modalImport.addEventListener('click', function (e) {
      if (e.target === $modalImport) closeImportModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$modalImport.classList.contains('hidden')) closeImportModal();
    });
    if ($importFile) $importFile.addEventListener('change', onImportFileChange);
    $btnImportDo.addEventListener('click', function () {
      var raw = $importInput.value.trim();
      var s = null;
      try { s = JSON.parse(raw); } catch (e) { s = null; }
      s = normalizeState(s);
      if (!s) {
        showToast('Не удалось разобрать данные: проверьте, что вставлен JSON целиком', 'err');
        return;
      }
      var mode = 'replace';
      for (var mi = 0; mi < $importModeRadios.length; mi++) {
        if ($importModeRadios[mi].checked) { mode = $importModeRadios[mi].value; break; }
      }
      if (mode === 'add') {
        /* Добавить: вкладки импорта добавляются к существующим (в конце).
           Если уже есть вкладки с теми же именами — переименовываем
           импортированные (Вкладка 1 → Вкладка 1 (2) и т.д.). */
        var used = {};
        for (var u = 0; u < state.tabs.length; u++) used[state.tabs[u].name] = true;
        for (var i = 0; i < s.tabs.length; i++) {
          var n = s.tabs[i].name;
          if (used[n]) {
            var k = 2;
            while (used[n + ' (' + k + ')']) k++;
            n = n + ' (' + k + ')';
          }
          used[n] = true;
          s.tabs[i].name = n;
        }
        state.tabs = state.tabs.concat(s.tabs);
        state.active = state.tabs.length - 1; // переходим на последнюю добавленную
      } else {
        state = s;
      }
      save();
      renderTabs();
      loadForm();
      renderChips();
      showSavedResults();
      closeImportModal();
      showToast('Импортировано вкладок: ' + s.tabs.length + (mode === 'add' ? ' (добавлено к существующим)' : ' (перезаписано)'), 'ok');
    });
    $importInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        $btnImportDo.click();
      }
    });
    bindModalTabs('import');
  }
  /* Вкладки внутри модалок (импорт: text/file, экспорт: file/text).
     setModalTab(modal, key) — переключает активную вкладку и панели;
     bindModalTabs(modal) — вешает клики по кнопкам .modal-tab. */
  function setModalTab(modal, key) {
    var tabs = document.querySelectorAll('#modal-' + modal + ' .modal-tab');
    var panes = document.querySelectorAll('#modal-' + modal + ' [id*="-pane-"]');
    for (var i = 0; i < tabs.length; i++) {
      var k = tabs[i].id.replace(/^tab-.*-(.+)$/, '$1');
      tabs[i].classList.toggle('active', k === key);
    }
    for (var j = 0; j < panes.length; j++) {
      var pk = panes[j].id.replace(/^.*-pane-/, '');
      panes[j].classList.toggle('hidden', pk !== key);
    }
  }
  function bindModalTabs(modal) {
    var tabs = document.querySelectorAll('#modal-' + modal + ' .modal-tab');
    for (var i = 0; i < tabs.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var k = btn.id.replace(/^tab-.*-(.+)$/, '$1');
          setModalTab(modal, k);
        });
      })(tabs[i]);
    }
  }
  /* ===== Модалки «Шпаргалка» / «Справка» (верхнее меню страницы калькулятора) =====
     Открываются кнопками #btn-help-cheat / #btn-help-help.
     Закрытие: крестик / «Закрыть» / Escape / клик по затемнению.
     Содержимое подключено PHP-include (help_cheat.php / help_help.php). */
  var $modalCheat = document.getElementById('modal-cheat');
  var $modalHelp = document.getElementById('modal-help');
  var $btnHelpCheat = document.getElementById('btn-help-cheat');
  var $btnHelpHelp = document.getElementById('btn-help-help');
  var $btnCheatClose = document.getElementById('btn-cheat-close');
  var $btnCheatCancel = document.getElementById('btn-cheat-cancel');
  var $btnHelpClose = document.getElementById('btn-help-close');
  var $btnHelpCancel = document.getElementById('btn-help-cancel');
  function bindHelpModal(backdrop, openBtn, closeBtns) {
    if (!backdrop || !openBtn) return;
    openBtn.addEventListener('click', function () {
      hideTip(); // не даём подсказке множителя висеть поверх модалки
      backdrop.classList.remove('hidden');
    });
    for (var i = 0; i < closeBtns.length; i++) {
      (function (b) {
        if (b) b.addEventListener('click', function () { backdrop.classList.add('hidden'); });
      })(closeBtns[i]);
    }
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) backdrop.classList.add('hidden'); // клик по затемнению
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) backdrop.classList.add('hidden');
    });
  }
  bindHelpModal($modalCheat, $btnHelpCheat, [$btnCheatClose, $btnCheatCancel]);
  bindHelpModal($modalHelp, $btnHelpHelp, [$btnHelpClose, $btnHelpCancel]);
  /* ===== Экспериментальный режим «перелёт» (модалка #modal-overshoot) =====
     Открывается НЕВИДИМОЙ кнопкой на заголовке «Результаты» (для тех, кто
     умеет переодеваться). Закрытие: крестик / «Закрыть» / Escape / затемнение.
     «Подсчёт» — computeOvershoot, результат рисуется в .over-results. */
  var $modalOver = document.getElementById('modal-overshoot');
  var $btnOverClose = document.getElementById('btn-over-close');
  var $btnOverCancel = document.getElementById('btn-over-cancel');
  var $btnOverCalc = document.getElementById('btn-over-calc');
  var $overS = document.getElementById('over-s');
  var $overBonus = document.getElementById('over-bonus');
  var $overResults = document.getElementById('over-results');
  function openOverModal() {
    if (!$modalOver) return;
    hideTip();
    readForm(); // подхватить последние «Уже набрано»/«Нужно набрать»
    var t = tab();
    $overS.value = '';
    if ($overBonus) $overBonus.checked = false; // галочка «с бонусом» — сброс
    $overResults.innerHTML = '';
    $modalOver.classList.remove('hidden');
    $overS.focus();
  }
  function closeOverModal() {
    if (!$modalOver) return;
    $modalOver.classList.add('hidden');
  }
  /* Строка варианта «перелёт»: 2/3/4 термина + кнопка копирования.
     Термин с done=true (совершенный ход) помечается классом .done. */
  function overRow(s) {
    var cls = 'variant-row over-row' +
      (s.actions === 2 ? ' two' : s.actions === 3 ? ' three' : ' four');
    var h = '<div class="' + cls + '">';
    for (var i = 0; i < s.terms.length; i++) {
      var tt = s.terms[i];
      /* подсказка (data-tip) — на множителе .m внутри termHtml, а НЕ на .term */
      var termCls = 'term' + (tt.done ? ' done' : '');
      var doneMark = tt.done ? '<span class="done-mark" title="Совершенный ход (M &times; P)">&#10003;</span>' : '';
      h += '<div class="' + termCls + '">' + doneMark + termHtml(tt) + '</div>';
    }
    h += '<button type="button" class="row-copy-btn" title="Копировать ход" aria-label="Копировать ход строки в буфер обмена"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>';
    h += '</div>';
    return h;
  }
  function runOvershoot() {
    if (!$modalOver) return;
    readForm();
    var t = tab();
    var P = num($overS.value);
    if (P < 3) {
      $overResults.innerHTML = '<p class="empty-note">Введите очки на поле (не меньше 3).</p>';
      return;
    }
    var withBonus = $overBonus ? $overBonus.checked : false;
    var res = computeOvershoot(t.already, t.target, t.mults, t.bonus, P, withBonus);
    var need = res.need;
    /* calc.php (расширенная версия): разделители тысяч (\u00A0) в «Уже набрано»/«Нужно набрать»/«Осталось» */
    var html = '<p class="summary">Уже набрано: <span class="c">' + groupNum(t.already) +
      '</span> &middot; Нужно набрать: <span class="c">' + groupNum(t.target) +
      '</span> &middot; Осталось: <span class="c">' + groupNum(need) + '</span>' +
      ' &middot; Очки на поле: <span class="c">' + groupNum(P) + '</span></p>';
    if (!t.mults.length) {
      html += '<p class="empty-note">Добавьте хотя бы один множитель.</p>';
    } else if (need <= 0) {
      html += '<p class="empty-note">Осталось 0 или меньше: перелёт невозможен, подсчёт не нужен.</p>';
    } else if (res.overAll) {
      /* Ни один множитель из рассматриваемого набора не влезает:
         даже с наименьшим M из набора наберётся P*M > осталось. */
      var minM = Math.min.apply(null, t.mults.map(function (x) { return x.v; }));
      var bO = num(t.bonus);
      if (withBonus && bO > 0) {
        /* Галочка стоит: рассматривались ТОЛЬКО бонусные множители (m+b). */
        var minBM = minM + bO;
        html += '<p class="empty-note">С бонусными множителями любой ход перелетает: даже с наименьшим бонусным (<span class="c">' + minBM + ' = ' + minM + '+' + bO + '</span>) наберётся <span class="c">' + (P * minBM) + '</span>, а осталось только <span class="c">' + need + '</span>. Снимите галочку «с бонусом» или уменьшите очки на поле.</p>';
      } else {
        html += '<p class="empty-note">С любым множителем будет перебор: даже с наименьшим (<span class="c">' + minM + '</span>) наберётся <span class="c">' + (P * minM) + '</span>, а осталось только <span class="c">' + need + '</span>. Уменьшите очки на поле.</p>';
      }
    } else if (!res.solutions.length) {
      /* Какой-то множитель влезает (P*M &le; осталось), но остаток R = need - P*M
         нельзя закрыть обязательным вторым ходом на том же M и 1-2 доп. ходами. */
      var setNote = (withBonus && num(t.bonus) > 0) ? ' (рассматривались только бонусные множители m+' + num(t.bonus) + ')' : '';
      html += '<p class="empty-note">Не найдено вариантов (2/3/4 хода): остаток после M&times;P нельзя закрыть оставшимися ходами из имеющихся множителей' + setNote + '. Попробуйте другие очки на поле.</p>';
    } else {
      html += '<p class="modal-note">Показаны: <b>все</b> варианты в 2 хода и <b>лучшие 5</b> в 3 и в 4 хода (внутри группы — по возрастанию очков). Галочка &#10003; — совершенный ход (M &times; P), дальше — обязательный второй ход на том же M и добор остатка.</p>';
      /* группируем по числу ходов: 2, 3, 4 */
      var byActions = { 2: [], 3: [], 4: [] };
      res.solutions.forEach(function (s) { byActions[s.actions].push(s); });
      [2, 3, 4].forEach(function (a) {
        if (byActions[a].length) {
          html += '<div class="group-title">' + a + ' хода</div>' + byActions[a].map(overRow).join('');
        }
      });
    }
    $overResults.innerHTML = html;
    bindTips();
  }
  if ($modalOver) {
    $btnOverClose.addEventListener('click', closeOverModal);
    $btnOverCancel.addEventListener('click', closeOverModal);
    $btnOverCalc.addEventListener('click', runOvershoot);
    $modalOver.addEventListener('click', function (e) {
      if (e.target === $modalOver) closeOverModal(); // клик по затемнению
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$modalOver.classList.contains('hidden')) closeOverModal();
    });
    $overS.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); runOvershoot(); }
    });
    /* кнопка «очистить» поля «Очки на поле» (своя, не общая .clear-btn —
       чтобы не сбрасывать результаты основной формы) */
    var $btnOverSClear = document.getElementById('btn-over-s-clear');
    if ($btnOverSClear) {
      $btnOverSClear.addEventListener('click', function () {
        $overS.value = '';
        $overS.focus();
        $overResults.innerHTML = '';
      });
    }
    /* Если подсчёт уже выполнен, а пользователь меняет галочку «с бонусом»
       или значение поля «Очки на поле» — результаты устаревают: очищаем. */
    if ($overBonus) {
      $overBonus.addEventListener('change', function () {
        if ($overResults.innerHTML.trim() !== '') $overResults.innerHTML = '';
      });
    }
    if ($overS) {
      $overS.addEventListener('input', function () {
        if ($overResults.innerHTML.trim() !== '') $overResults.innerHTML = '';
      });
    }
    /* копирование хода в строках результата «перелёт» */
    $overResults.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var copyBtn = t.closest('.row-copy-btn');
      if (copyBtn) {
        var row = copyBtn.closest('.over-row');
        if (row) copyRow(row);
        return;
      }
      var row2 = t.closest('.over-row');
      if (row2) selectOverRow(row2);
    });
  }
  /* Видимая кнопка-самолётик (.over-trigger) ПОСЛЕ надписи «Результаты»:
     открывает модалку «перелёт». Она вставляется в <h2 class="results-h">
     внутри renderResults, поэтому клики обрабатываем делегированием по
     #results (innerHTML сбрасывается). */
  $results.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('.over-trigger')) { openOverModal(); return; }
    if (t.closest('.cheat-trigger')) {
      var mc = document.getElementById('modal-cheat');
      if (mc) { hideTip(); mc.classList.remove('hidden'); }
      return;
    }
  });
  /* Кнопка «очистить поле» (.clear-btn, крестик справа от поля):
     очищает поле (data-target), сохраняет состояние, сбрасывает результаты
     (аналог ввода). */
  var clearBtns = document.querySelectorAll('.clear-btn');
  for (var ci = 0; ci < clearBtns.length; ci++) {
    (function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var el = document.getElementById(btn.getAttribute('data-target'));
        if (!el) return;
        el.value = '';
        el.focus();
        readForm();
        save();
        hideResults();
      });
    })(clearBtns[ci]);
  }
  var pasteBtns = document.querySelectorAll('.paste-btn');
  for (var pi = 0; pi < pasteBtns.length; pi++) {
    (function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var el = document.getElementById(btn.getAttribute('data-target'));
        if (el) doPaste(btn, el);
      });
    })(pasteBtns[pi]);
  }
  $btnAddMult.addEventListener('click', addMult);
  $newMult.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); addMult(); }
  });
  $btnAddTab.addEventListener('click', addTab);
  $btnReset.addEventListener('click', function () {
    if (!confirm('Сбросить параметры и множители текущей вкладки?')) return;
    var t = tab();
    t.already = 0; t.target = 0; t.bonus = ''; t.mults = []; t.results = [];
    $newMult.value = '';
    if ($newMultTip) $newMultTip.value = '';
    save();
    loadForm();
    renderChips();
    hideResults();
  });
  /* ================= старт ================= */
  renderTabs();
  loadForm();
  renderChips();
  showSavedResults();
  bindTips();
})();