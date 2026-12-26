'use strict';

$(function () {
  const $form = $('#checkout-form');
  const $error = $('#checkout-error');
  const $pay = $('#pay-btn');
  const $fields = $('#address-fields');

  function show(id) {
    $('#checkout-loading').prop('hidden', true);
    $('.checkout-message, #checkout-form').prop('hidden', true);
    $('#' + id).prop('hidden', false);
  }

  function showFields(open) {
    $fields.prop('hidden', !open);
    $('#edit-details').attr('aria-expanded', String(open)).prop('hidden', open);
  }

  function deliverLine(address, label) {
    const place = [address.postcode, address.city].filter(Boolean).join(' ');
    const line = [address.address_line, place].filter(Boolean).join(', ');
    return line || (label ? label.split(',').slice(0, 2).join(',') : 'No delivery address yet');
  }

  function renderSummary(cart) {
    $('#back-to-menu').attr('href', 'restaurant.html?id=' + cart.restaurant.id);
    $('#summary-from').text('From ' + cart.restaurant.name);

    const $lines = $('#summary-lines').empty();
    cart.lines.forEach(function (line) {
      $('<li class="summary-line"></li>')
        .append($('<span>').text(line.quantity + ' × ' + line.name))
        .append($('<span>').text(Gursha.euros(line.line_cents)))
        .appendTo($lines);
    });

    $('#summary-subtotal').text(Gursha.euros(cart.subtotal_cents));
    $('#summary-fee-label').text(cart.restaurant.distance_m === null ? 'Delivery' : 'Delivery · ' + Gursha.km(cart.restaurant.distance_m));
    $('#summary-fee').text(cart.fee_cents === null ? '—' : Gursha.euros(cart.fee_cents));
    $('#summary-total').text(Gursha.euros(cart.total_cents));
    $('#summary-eta').text(cart.restaurant.eta_minutes ? 'Arrives in about ' + cart.restaurant.eta_minutes + ' min' : '');

    const $problems = $('#summary-problems').empty();
    cart.problems.forEach(function (p) {
      $('<li>').text(p.message).appendTo($problems);
    });
    $('#summary-alert').prop('hidden', cart.problems.length === 0);

    const first = cart.problems[0];
    const needsAddress = Boolean(first && first.code === 'no_address');
    $pay
      .text(cart.can_checkout ? 'Pay ' + Gursha.euros(cart.total_cents) : first.action)
      .toggleClass('js-open-address', needsAddress)
      .attr('type', needsAddress ? 'button' : 'submit')
      .prop('disabled', !cart.can_checkout && !needsAddress);
  }

  function load() {
    return $.getJSON('/api/checkout').done(function (data) {
      if (data.cart.lines.length === 0 || !data.cart.restaurant) {
        show('checkout-empty');
        return;
      }
      if (!data.user) {
        show('checkout-guest');
        return;
      }
      if (data.user.role !== 'customer') {
        show('checkout-role');
        return;
      }
      ['address_line', 'city', 'postcode', 'rider_notes'].forEach(function (name) {
        $('#' + name).val(data.address[name] || '');
      });
      $('#phone').val(data.phone || $('#phone').val());
      $('#deliver-line').text(deliverLine(data.address, data.location));
      $('#deliver-pin').text(data.location ? 'Pin: ' + data.location : '');
      $('#deliver-hint').prop('hidden', data.complete || !data.location);
      showFields(!data.complete && Boolean(data.location));
      renderSummary(data.cart);
      show('checkout-form');
    });
  }

  $('#edit-details').on('click', function () {
    showFields(true);
    $('#address_line').trigger('focus');
  });

  $(document).on('gursha:location-changed', function () {
    $error.prop('hidden', true);
    load();
  });

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    if (!this.checkValidity()) {
      showFields(true);
      this.reportValidity();
      return;
    }
    $pay.prop('disabled', true).text('Paying…');

    Gursha.post('/api/orders', $form.serialize())
      .done(function (order) {
        $('#back-to-menu').prop('hidden', true);
        $('#checkout-title').text('Thank you');
        $('#done-ref').text('Order ' + order.ref);
        $('#done-text').text(order.restaurant + ' has your order. You paid ' + Gursha.euros(order.total_cents) + '.');
        show('checkout-done');
        Gursha.cart.refresh();
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
        load();
      });
  });

  load();
});