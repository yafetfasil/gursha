'use strict';

// Admin Money page: where the money is, the weekly payout run (BR-80) and past runs.
// The Earnings tab is drawn by earnings.js from /api/admin/money/earnings.
$(function () {
  const ROLE_TEXT = { merchant: 'Restaurant', rider: 'Rider' };
  const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
  const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const $error = $('#admin-error');
  const $ok = $('#admin-ok');
  const dialog = document.getElementById('confirm-dialog');
  let due = null;

  function localDate(value) {
    const parts = value.split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function weekLabel(start, end) {
    return dayMonth.format(localDate(start)) + ' – ' + dayMonth.format(localDate(end));
  }

  function endOfWeek(start) {
    const date = localDate(start);
    date.setDate(date.getDate() + 6);
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }

  function row(name, middle, amount, extraClass) {
    return $('<li class="day-row"></li>').addClass(extraClass || '')
      .append($('<span class="day-name"></span>').text(name))
      .append($('<span class="day-count"></span>').text(middle))
      .append($('<span class="day-amount"></span>').text(amount));
  }

  function render(data) {
    $('#m-held').text(Gursha.euros(data.held_cents));
    $('#m-merchants').text(Gursha.euros(data.owed_merchants));
    $('#m-riders').text(Gursha.euros(data.owed_riders));
    $('#m-commission').text(Gursha.euros(data.commission_cents));
    $('#m-paid-out').text(Gursha.euros(data.paid_out_cents) + ' paid out in total');

    due = data.due;
    const label = weekLabel(due.week_start, due.week_end);
    $('#due-title').text('Payout for ' + label);
    const $list = $('#due-list').empty();
    if (due.done) {
      $('#due-badge').text('Paid').removeClass('is-paused').addClass('is-live');
      $('#due-hint').text('Paid ' + dateTime.format(new Date(due.done.at)) + ' by ' + due.done.by + ': '
        + due.done.accounts_paid + (due.done.accounts_paid === 1 ? ' account, ' : ' accounts, ') + Gursha.euros(due.done.total_cents)
        + '. The next payout can run from Monday.');
      $('#run-payout').prop('hidden', true);
    } else {
      const total = due.accounts.reduce(function (sum, account) { return sum + account.cents; }, 0);
      $('#due-badge').text('Due').removeClass('is-live').addClass('is-paused');
      $('#due-hint').text(due.accounts.length === 0
        ? 'Nobody earned anything to pay out for this week.'
        : 'Pays what each account earned up to Sunday midnight. Anything earned since then waits for next week.');
      due.accounts.forEach(function (account) {
        $list.append(row(account.name, ROLE_TEXT[account.type], Gursha.euros(account.cents)));
      });
      $('#run-payout').prop('hidden', false).prop('disabled', due.accounts.length === 0)
        .text(due.accounts.length === 0 ? 'Nothing to pay' : 'Run payout · ' + Gursha.euros(total));
      due.total = total;
    }

    const $runs = $('#runs-list').empty();
    $('#runs-empty').prop('hidden', data.runs.length > 0);
    data.runs.forEach(function (run) {
      $runs.append(row('Week ' + weekLabel(run.week_start, endOfWeek(run.week_start)),
        run.accounts_paid + (run.accounts_paid === 1 ? ' account · ' : ' accounts · ') + dateTime.format(new Date(run.at)),
        Gursha.euros(run.total_cents)));
    });
  }

  function load() {
    return $.getJSON('/api/admin/money')
      .done(render)
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  }

  $('#run-payout').on('click', function () {
    $('#confirm-title').text('Run the payout for ' + weekLabel(due.week_start, due.week_end) + '?');
    $('#confirm-text').text('Pays ' + due.accounts.length + (due.accounts.length === 1 ? ' account ' : ' accounts ')
      + Gursha.euros(due.total) + ' in total. Each payment is recorded in the ledger and cannot be undone.');
    dialog.showModal();
  });
  $('#confirm-cancel').on('click', function () {
    dialog.close();
  });
  $('#confirm-form').on('submit', function (event) {
    event.preventDefault();
    dialog.close();
    $('#run-payout').prop('disabled', true);
    Gursha.post('/api/admin/payouts', { week_start: due.week_start })
      .done(function (data) {
        $error.prop('hidden', true);
        $ok.text('Payout done: ' + data.accounts_paid + (data.accounts_paid === 1 ? ' account, ' : ' accounts, ')
          + Gursha.euros(data.total_cents) + '.').prop('hidden', false);
      })
      .fail(function (xhr) {
        $ok.prop('hidden', true);
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      })
      .always(load);
  });

  // Tabs (WAI-ARIA tabs pattern); the hash keeps the open tab on reload.
  const TABS = ['tab-payouts', 'tab-earnings'];
  function selectTab(id, focus) {
    TABS.forEach(function (each) {
      const selected = each === id;
      const $tab = $('#' + each).attr({ 'aria-selected': String(selected), tabindex: selected ? '0' : '-1' });
      $('#' + $tab.attr('aria-controls')).prop('hidden', !selected);
    });
    if (focus) {
      document.getElementById(id).focus();
    }
    history.replaceState(null, '', id === 'tab-earnings' ? '#earnings' : '#payouts');
  }
  $('.seg-tab').on('click', function () {
    selectTab(this.id, false);
  });
  $('.seg-tab').on('keydown', function (event) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      selectTab(this.id === 'tab-payouts' ? 'tab-earnings' : 'tab-payouts', true);
    }
  });

  if (window.location.hash === '#earnings') {
    selectTab('tab-earnings', false);
  }
  load();
});