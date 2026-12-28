'use strict';

$(function () {
  const LABELS = {
    placed: 'Waiting for the restaurant',
    preparing: 'Being prepared',
    ready: 'Ready for pickup',
    picked_up: 'On the way',
    delivered: 'Delivered',
    rejected: 'Declined · refunded',
    cancelled: 'Cancelled · refunded'
  };
  const ACTIVE = ['placed', 'preparing', 'ready', 'picked_up'];
  const ENDED = ['rejected', 'cancelled'];
  const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  $.getJSON('/api/orders')
    .done(function (data) {
      $('#orders-loading').prop('hidden', true);
      $('#orders-empty').prop('hidden', data.orders.length > 0);
      const $list = $('#order-history');
      data.orders.forEach(function (order) {
        const $item = Gursha.fromTemplate('history-template');
        $item.find('.history-item').attr('href', 'order.html?ref=' + encodeURIComponent(order.ref));
        $item.find('.history-restaurant').text(order.restaurant);
        $item.find('.history-meta').text(dateFormat.format(new Date(order.created_at)) + ' · '
          + order.items + (order.items === 1 ? ' item' : ' items') + ' · ' + order.ref);
        $item.find('.history-thumb').attr('src', order.restaurant_image || 'img/sefed.svg');
        $item.find('.history-status').text(LABELS[order.status] || order.status)
          .toggleClass('is-active', ACTIVE.indexOf(order.status) !== -1)
          .toggleClass('is-ended', ENDED.indexOf(order.status) !== -1);
        $item.find('.history-total').text(Gursha.euros(order.total_cents));
        $list.append($item);
      });
    })
    .fail(function (xhr) {
      if (xhr.status === 401) {
        window.location.href = 'login.html?next=orders.html';
        return;
      }
      $('#orders-loading').prop('hidden', true);
      $('#orders-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
    });
});