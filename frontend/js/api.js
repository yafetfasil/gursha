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

  // Files go as multipart form data; jQuery must not turn them into text or set its own type.
  function upload(path, formData) {
    function send() {
      return $.ajax({
        url: path,
        method: 'POST',
        data: formData,
        processData: false,
        contentType: false,
        dataType: 'json',
        headers: { 'X-CSRF-Token': csrfToken }
      });
    }
    return csrfToken ? send() : fetchToken().then(send);
  }

  // Shows a chosen photo before it is sent. A data: URL is allowed by the CSP (img-src data:).
  function previewPhoto(file, $into, alt) {
    const reader = new FileReader();
    reader.onload = function () {
      $('<img class="photo-thumb">').attr({ src: reader.result, alt: alt }).appendTo($into);
    };
    reader.readAsDataURL(file);
  }

  const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

  // The same limits as the server, checked early so the customer is not left waiting for a refusal.
  function photoProblem(files, max) {
    if (files.length > max) {
      return max === 1 ? 'Choose one photo.' : 'Add up to ' + max + ' photos.';
    }
    for (let i = 0; i < files.length; i++) {
      if (PHOTO_TYPES.indexOf(files[i].type) === -1) {
        return 'Photos must be JPEG, PNG or WebP images.';
      }
      if (files[i].size > PHOTO_MAX_BYTES) {
        return 'Each photo can be up to 5 MB.';
      }
    }
    return '';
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
    upload: upload,
    previewPhoto: previewPhoto,
    photoProblem: photoProblem,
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