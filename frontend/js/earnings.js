'use strict';

// Earnings page for merchants and riders (BR-79): weekly earnings and the monthly statement.
// The admin Money page reuses the weekly view with its own endpoint (data-endpoint) and no statement.
$(function () {
  const AREAS = { merchant: 'Partner', rider: 'Rider' };
  const COUNT_WORDS = { merchant: ['order', 'orders'], rider: ['delivery', 'deliveries'], platform: ['order', 'orders'] };
  const WEEK_ENDPOINT = $('#panel-week').attr('data-endpoint') || '/api/earnings';
  const ENTRY_LABELS = {
    merchant_share: 'Delivered',
    rider_fee: 'Delivered',
    refund: 'Refund',
    rejected: 'Declined',
    cancelled: 'Cancelled by customer'
  };
  const dayName = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric' });
  const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
  const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
  const shortDay = new Intl.DateTimeFormat('en-GB', { weekday: 'narrow' });
  const $error = $('#earnings-error');
  let role = null;
  let week = null;
  let month = null;
  let statementLoaded = false;

  // "2026-12-21" as a local date (no time zone shift).
  function parseDate(value) {
    const parts = value.split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2] || 1);
  }

  function addDays(value, days) {
    const date = parseDate(value);
    date.setDate(date.getDate() + days);
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }

  function addMonths(value, months) {
    const date = parseDate(value + '-01');
    date.setMonth(date.getMonth() + months);
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
  }

  function weekLabel(start, end) {
    return dayMonth.format(parseDate(start)) + ' – ' + dayMonth.format(parseDate(end));
  }

  function countText(count) {
    const words = COUNT_WORDS[role];
    return count + ' ' + (count === 1 ? words[0] : words[1]);
  }

  function showError(xhr) {
    if (xhr.status === 401) {
      window.location.href = 'login.html';
    } else if (xhr.status === 403) {
      window.location.href = 'index.html';
    } else {
      $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
    }
  }

  function setRole(value) {
    if (role !== null) {
      return;
    }
    role = value;
    $('#brand-area').text(AREAS[role]);
    $('#brand-link, #back-link').attr('href', role + '.html');
  }

  function renderWeek(data) {
    setRole(data.role);
    week = data.week_start;
    $('#week-label').text(weekLabel(data.week_start, data.week_end));
    $('#week-total').text(Gursha.euros(data.total_cents));
    $('#week-count').text(countText(data.count) + ' this week');
    $('#week-prev').prop('disabled', !data.has_previous);
    $('#week-next').prop('disabled', !data.has_next);

    if (data.role === 'merchant' && data.sales_cents > 0) {
      let split = 'Sales ' + Gursha.euros(data.sales_cents) + ' · Commission −' + Gursha.euros(data.commission_cents);
      if (data.adjustment_cents !== 0) {
        split += ' · Refunds and adjustments ' + Gursha.euros(data.adjustment_cents);
      }
      $('#week-split').text(split).prop('hidden', false);
    } else {
      $('#week-split').prop('hidden', true);
    }

    const highest = Math.max.apply(null, data.days.map(function (day) { return day.cents; }).concat([1]));
    const $bars = $('#week-bars').empty();
    const $list = $('#day-list').empty();
    data.days.forEach(function (day) {
      const share = Math.max(0, day.cents) / highest;
      const $bar = $('<div class="week-bar"></div>').toggleClass('is-zero', day.cents <= 0);
      $bar[0].style.height = Math.max(4, Math.round(share * 100)) + '%';
      $('<div class="week-day"></div>').append($bar)
        .append($('<span class="week-day-name"></span>').text(shortDay.format(parseDate(day.date))))
        .appendTo($bars);

      $list.append(dayItem(day, $list.children().length));
    });
  }

  // A day with ledger rows (or declined orders) opens to show each of them (BR-79).
  function dayItem(day, index) {
    const $item = $('<li class="day-item"></li>');
    const hasEntries = day.entries.length > 0;
    const $row = $(hasEntries ? '<button class="day-row day-toggle" type="button" aria-expanded="false"></button>' : '<div class="day-row"></div>')
      .toggleClass('is-empty', day.count === 0 && day.cents === 0)
      .append($('<span class="day-name"></span>').text(dayName.format(parseDate(day.date))))
      .append($('<span class="day-count"></span>').text(day.count > 0 ? countText(day.count) : ''))
      .append($('<span class="day-amount"></span>').text(Gursha.euros(day.cents)));
    $item.append($row);
    if (hasEntries) {
      const id = 'day-entries-' + index;
      $row.attr('aria-controls', id);
      const $entries = $('<ul class="day-entries" hidden></ul>').attr('id', id);
      day.entries.forEach(function (entry) {
        $('<li class="day-entry"></li>')
          .append($('<span></span>').text(entry.time + (entry.ref ? ' · ' + entry.ref : '')))
          .append($('<span class="day-count"></span>').text(ENTRY_LABELS[entry.kind] || entry.kind))
          .append($('<span class="day-amount"></span>').text(entry.cents === 0 ? '—' : Gursha.euros(entry.cents)))
          .appendTo($entries);
      });
      $item.append($entries);
    }
    return $item;
  }

  $('#day-list').on('click', '.day-toggle', function () {
    const open = $(this).attr('aria-expanded') !== 'true';
    $(this).attr('aria-expanded', String(open));
    $('#' + $(this).attr('aria-controls')).prop('hidden', !open);
  });

  function renderStatement(data) {
    setRole(data.role);
    month = data.month;
    const label = monthName.format(parseDate(data.month + '-01'));
    $('#balance').text(Gursha.euros(data.balance_cents));
    $('#paid-label').text('Paid in ' + label.split(' ')[0]);
    $('#paid').text(Gursha.euros(data.paid_cents));
    $('#month-label').text(label);
    $('#month-prev').prop('disabled', !data.has_previous);
    $('#month-next').prop('disabled', !data.has_next);
    $('#statement-empty').prop('hidden', data.entries.length > 0);

    const $list = $('#statement-list').empty();
    data.entries.forEach(function (entry) {
      const $row = Gursha.fromTemplate('statement-template');
      if (entry.type === 'payout') {
        $row.addClass('is-payout');
        $row.find('.day-name').text('Payout · ' + dayMonth.format(parseDate(entry.date))
          + (entry.week_start ? ' for ' + weekLabel(entry.week_start, addDays(entry.week_start, 6)) : ''));
        $row.find('.day-count').text('Paid');
      } else {
        $row.find('.day-name').text('Week ' + weekLabel(entry.week_start, addDays(entry.week_start, 6)));
        $row.find('.day-count').text(entry.pending ? 'Pending' : 'Paid out').toggleClass('is-pending', entry.pending);
      }
      $row.find('.day-amount').text(Gursha.euros(entry.cents));
      $list.append($row);
    });
  }

  function loadWeek(start) {
    $error.prop('hidden', true);
    return $.getJSON(WEEK_ENDPOINT, start ? { week: start } : {}).done(renderWeek).fail(showError);
  }

  function loadStatement(value) {
    $error.prop('hidden', true);
    return $.getJSON('/api/statement', value ? { month: value } : {})
      .done(function (data) {
        statementLoaded = true;
        renderStatement(data);
      })
      .fail(showError);
  }

  $('#week-prev').on('click', function () { loadWeek(addDays(week, -7)); });
  $('#week-next').on('click', function () { loadWeek(addDays(week, 7)); });
  loadWeek(null);

  if (!document.getElementById('tab-statement')) {
    return;
  }

  // Tabs (WAI-ARIA tabs pattern); the hash keeps the open tab on reload.
  const $tabs = $('.seg-tab');
  function selectTab(id, focus) {
    $tabs.each(function () {
      const selected = this.id === id;
      $(this).attr({ 'aria-selected': String(selected), tabindex: selected ? '0' : '-1' });
      $('#' + $(this).attr('aria-controls')).prop('hidden', !selected);
    });
    if (focus) {
      document.getElementById(id).focus();
    }
    history.replaceState(null, '', id === 'tab-statement' ? '#statement' : '#earnings');
    if (id === 'tab-statement' && !statementLoaded) {
      loadStatement(null);
    }
  }

  $tabs.on('click', function () {
    selectTab(this.id, false);
  });
  $tabs.on('keydown', function (event) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      selectTab(this.id === 'tab-week' ? 'tab-statement' : 'tab-week', true);
    }
  });

  $('#month-prev').on('click', function () { loadStatement(addMonths(month, -1)); });
  $('#month-next').on('click', function () { loadStatement(addMonths(month, 1)); });

  if (window.location.hash === '#statement') {
    selectTab('tab-statement', false);
  }
});