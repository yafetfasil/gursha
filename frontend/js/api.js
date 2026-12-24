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

  return { post: post, me: me, errorMessage: errorMessage };
})();