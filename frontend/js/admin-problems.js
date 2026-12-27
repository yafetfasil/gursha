'use strict';

// Admin: problem reports (BR-81 to BR-86). Open reports come oldest first; each opens on its order page.
$(function () {
  const dayTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const STATUS_TEXT = { open: 'Open', refunded: 'Refunded', declined: 'Declined' };
  const $rows = $('#problem-rows');
  let filter = window.location.hash === '#resolved' ? 'resolved' : 'open';

  function load() {
    return $.getJSON('/api/admin/problems', { status: filter })
      .done(function (data) {
        $('#admin-error').prop('hidden', true);
        $rows.empty();
        data.problems.forEach(function (problem) {
          const $row = Gursha.fromTemplate('problem-row-template')
            .attr('href', 'admin-order.html?ref=' + encodeURIComponent(problem.ref));
          $row.find('.order-row-ref').text(problem.ref);
          $row.find('.order-row-restaurant').text(problem.kind_text);
          $row.find('.order-row-customer').text(problem.restaurant + ' · ' + problem.customer);
          $row.find('.order-row-status').text(STATUS_TEXT[problem.status]
            + (problem.paid_by ? ' · paid by ' + (problem.paid_by === 'merchant' ? 'restaurant' : 'Gursha') : ''));
          $row.find('.order-row-total').text(problem.refund_cents === null ? '' : Gursha.euros(problem.refund_cents));
          $row.find('.order-row-age').text(dayTime.format(new Date(problem.created_at)));
          $rows.append($row);
        });
        const n = data.problems.length;
        $('#list-count').text(n === 0
          ? (filter === 'open' ? 'No open reports. All caught up.' : 'No resolved reports yet.')
          : n + (n === 1 ? ' report' : ' reports') + (filter === 'open' ? ', oldest first.' : ', newest first.'));
      })
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        $('#admin-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  }

  function selectTab(value, focus) {
    filter = value;
    ['open', 'resolved'].forEach(function (each) {
      $('#tab-' + each).attr({ 'aria-selected': String(each === value), tabindex: each === value ? '0' : '-1' });
    });
    $('#problem-panel').attr('aria-labelledby', 'tab-' + value);
    if (focus) {
      document.getElementById('tab-' + value).focus();
    }
    history.replaceState(null, '', '#' + value);
    load();
  }

  $('.seg-tab').on('click', function () {
    selectTab(this.id.replace('tab-', ''), false);
  });
  $('.seg-tab').on('keydown', function (event) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      selectTab(filter === 'open' ? 'resolved' : 'open', true);
    }
  });

  selectTab(filter, false);
});