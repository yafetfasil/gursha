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

  function isOrderable(restaurant) {
    return restaurant.is_open && !restaurant.is_paused;
  }

  function statusText(restaurant) {
    if (restaurant.is_paused) {
      return 'Not taking orders right now';
    }
    if (!restaurant.is_open) {
      return restaurant.opens_next ? 'Opens at ' + restaurant.opens_next : 'Closed now';
    }
    return 'Open · ready in about ' + restaurant.prep_minutes + ' min';
  }

  return {
    post: post,
    me: me,
    errorMessage: errorMessage,
    fromTemplate: fromTemplate,
    euros: euros,
    isOrderable: isOrderable,
    statusText: statusText
  };
})();