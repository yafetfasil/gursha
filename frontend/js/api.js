'use strict';

const Gursha = (function () {
  let csrfToken = null;

  function fetchToken() {
    return $.getJSON('/api/csrf').then(function (data) {
      csrfToken = data.token;
      return csrfToken;
    });
  }

  function post(path, data) {
    function send() {
      return $.ajax({
        url: path,
        method: 'POST',
        data: data,
        dataType: 'json',
        headers: { 'X-CSRF-Token': csrfToken }
      });
    }
    return csrfToken ? send() : fetchToken().then(send);
  }

  function me() {
    return $.getJSON('/api/me').then(function (data) {
      return data.user;
    });
  }

  function errorMessage(xhr) {
    return (xhr.responseJSON && xhr.responseJSON.error) || 'Something went wrong. Please try again.';
  }

  function fromTemplate(id) {
    const template = document.getElementById(id);
    return $(template.content.firstElementChild.cloneNode(true));
  }

  const euroFormat = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

  function euros(cents) {
    return euroFormat.format(cents / 100);
  }

  function km(metres) {
    return (metres / 1000).toFixed(1) + ' km';
  }

  function isOrderable(restaurant) {
    return restaurant.is_open && !restaurant.is_paused && restaurant.in_range !== false;
  }

  function statusText(restaurant) {
    if (restaurant.in_range === false) {
      return 'Too far to deliver to your address';
    }
    if (restaurant.is_paused) {
      return 'Not taking orders right now';
    }
    if (!restaurant.is_open) {
      return restaurant.opens_next ? 'Opens at ' + restaurant.opens_next : 'Closed now';
    }
    if (restaurant.distance_m !== undefined) {
      return km(restaurant.distance_m) + ' · ' + euros(restaurant.fee_cents) + ' delivery · ' + restaurant.eta_minutes + ' min';
    }
    return 'Open · ready in about ' + restaurant.prep_minutes + ' min';
  }

  // Only ever navigate to one of our own pages, like "merchant.html". A full URL such as
  // "https://evil.example" falls back to the home page (no open redirect).
  function safePage(page) {
    return /^[a-z-]+\.html$/.test(page || '') ? page : 'index.html';
  }

  function showLocation(label) {
    if (label) {
      $('.address-pill span').text(label.split(',').slice(0, 2).join(','));
      $('.address-pill').attr('title', label);
    }
  }

  return {
    post: post,
    me: me,
    errorMessage: errorMessage,
    fromTemplate: fromTemplate,
    euros: euros,
    km: km,
    isOrderable: isOrderable,
    statusText: statusText,
    showLocation: showLocation,
    safePage: safePage
  };
})();