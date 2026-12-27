'use strict';

// Admin: the activity log with filters, 50 entries at a time. The filters live in the address.
$(function () {
  const ROLE_TEXT = { customer: 'Customer', merchant: 'Restaurant', rider: 'Rider', admin: 'Admin', system: 'System' };
  const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const params = new URLSearchParams(window.location.search);
  const $list = $('#activity-list');
  let lastId = null;
  let actionsLoaded = false;

  ['q', 'role', 'from', 'to'].forEach(function (key) {
    $('#f-' + key).val(params.get(key) || '');
  });

  function filters() {
    const result = {};
    ['q', 'role', 'action', 'from', 'to'].forEach(function (key) {
      const value = actionsLoaded || key !== 'action' ? $('#f-' + key).val() : (params.get('action') || '');
      if (value) {
        result[key] = value.trim();
      }
    });
    return result;
  }

  function words(action) {
    const text = action.replace(/_/g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function detailsText(details) {
    if (!details) {
      return '';
    }
    return Object.keys(details).map(function (key) {
      const value = details[key];
      return key.replace(/_/g, ' ') + ': ' + (typeof value === 'object' && value !== null ? JSON.stringify(value) : value);
    }).join(' · ');
  }

  function render(data, append) {
    if (!actionsLoaded) {
      const $select = $('#f-action');
      data.actions.forEach(function (action) {
        $('<option></option>').val(action).text(words(action)).appendTo($select);
      });
      $select.val(params.get('action') || '');
      actionsLoaded = true;
    }
    if (!append) {
      $list.empty();
    }
    data.entries.forEach(function (entry) {
      const $row = Gursha.fromTemplate('activity-template');
      $row.find('.activity-time').text(dateTime.format(new Date(entry.at)));
      $row.find('.activity-action').text(words(entry.action));
      $row.find('.activity-actor').text((ROLE_TEXT[entry.role] || 'Unknown') + (entry.actor ? ' · ' + entry.actor.name + ' (' + entry.actor.email + ')' : '') + (entry.ip ? ' · ' + entry.ip : ''));
      $row.find('.activity-details').text(detailsText(entry.details));
      if (entry.target) {
        const $target = entry.target.href ? $('<a></a>').attr('href', entry.target.href) : $('<span></span>');
        $row.find('.activity-target').append($target.text(entry.target.label));
      }
      $list.append($row);
      lastId = entry.id;
    });
    $('#activity-empty').prop('hidden', $list.children().length > 0);
    $('#activity-more').prop('hidden', !data.more);
  }

  function load(append) {
    const current = filters();
    if (!append) {
      history.replaceState(null, '', $.isEmptyObject(current) ? window.location.pathname : '?' + $.param(current));
      lastId = null;
    }
    const query = append ? $.extend({ before: lastId }, current) : current;
    return $.getJSON('/api/admin/activity', query)
      .done(function (data) {
        $('#admin-error').prop('hidden', true);
        render(data, append);
      })
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        $('#admin-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  }

  let typing = null;
  $('#f-q').on('input', function () {
    clearTimeout(typing);
    typing = setTimeout(function () { load(false); }, 300);
  });
  $('#f-role, #f-action, #f-from, #f-to').on('change', function () {
    load(false);
  });
  $('#activity-filters').on('submit', function (event) {
    event.preventDefault();
    load(false);
  });
  $('#activity-more').on('click', function () {
    load(true);
  });

  load(false);
});
