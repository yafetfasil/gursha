'use strict';

// Merchant dashboard: status, the pause switch (BR-19) and the profile (BR-20).
$(function () {
  const $switch = $('#taking-orders');
  const $form = $('#profile-form');
  const $error = $form.find('.form-error');
  const $ok = $form.find('.form-ok');
  const $save = $form.find('button[type="submit"]');

  function centsToInput(cents) {
    return (cents / 100).toFixed(2);
  }

  function showStatus(r) {
    $('#m-name').text(r.name);
    let status;
    let state;
    let visibility;
    if (r.status !== 'live') {
      status = 'Not live';
      state = 'off';
      visibility = 'Your restaurant is not visible to customers. Contact support if this is unexpected.';
    } else if (r.available_dishes === 0) {
      status = 'Hidden';
      state = 'hidden';
      visibility = 'Customers will see your restaurant as soon as you add at least one available dish.';
    } else if (r.is_paused) {
      status = 'Paused';
      state = 'paused';
      visibility = 'Customers can see your menu but can’t order until you switch orders back on.';
    } else {
      status = 'Live';
      state = 'live';
      visibility = r.available_dishes + (r.available_dishes === 1 ? ' dish' : ' dishes') + ' on your menu. Customers can order now.';
    }
    // The class picks the dot: green live, orange paused, hollow ring hidden, grey off.
    $('#m-status').text(status).removeClass('is-live is-paused is-hidden is-off').addClass('is-' + state);
    $('#m-visibility').text(visibility);
  }

  function setSwitch(taking) {
    $switch.attr('aria-checked', String(taking));
    $('#switch-label').text(taking ? 'Taking orders' : 'Paused');
  }

  function fillProfile(r, cuisines) {
    const $cuisine = $('#p-cuisine').empty();
    cuisines.forEach(function (c) {
      $('<option>').val(c).text(c).appendTo($cuisine);
    });
    $('#p-name').val(r.name);
    $cuisine.val(r.cuisine);
    $('#p-phone').val(r.phone || '');
    $('#p-description').val(r.description || '');
    $('#p-min-order').val(centsToInput(r.min_order_cents));
    $('#p-prep').val(r.prep_minutes);
    $('#p-address').text(r.address);
    showCover(r.image);
  }

  function showCover(image) {
    $('#cover-preview').attr('src', image || '').prop('hidden', !image);
    $('#cover-empty').prop('hidden', Boolean(image));
  }

  // The upload button only works once a usable photo is chosen.
  $('#cover-upload').prop('disabled', true);
  $('#cover-input').on('change', function () {
    const problem = this.files.length ? Gursha.photoProblem(this.files, 1) : null;
    $('#cover-ok').prop('hidden', true);
    $('#cover-error').text(problem || '').prop('hidden', !problem);
    $('#cover-upload').prop('disabled', this.files.length === 0 || Boolean(problem));
  });

  $('#cover-form').on('submit', function (event) {
    event.preventDefault();
    const files = $('#cover-input')[0].files;
    const problem = files.length === 0 ? 'Choose a photo first.' : Gursha.photoProblem(files, 1);
    $('#cover-ok').prop('hidden', true);
    if (problem) {
      $('#cover-error').text(problem).prop('hidden', false);
      return;
    }
    const form = new FormData();
    form.append('photo', files[0]);
    const $button = $('#cover-upload').prop('disabled', true).text('Uploading…');
    Gursha.upload('/api/merchant/restaurant/photo', form)
      .done(function (data) {
        $('#cover-error').prop('hidden', true);
        $('#cover-ok').text('New cover photo saved. Customers see it now.').prop('hidden', false);
        $('#cover-input').val('');
        showCover(data.image);
        $(document).trigger('merchant:cover-changed', [data.image]);
      })
      .fail(function (xhr) {
        $('#cover-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
      })
      .always(function () {
        $button.text('Upload photo').prop('disabled', $('#cover-input')[0].files.length === 0);
      });
  });

  let restaurant = null;

  function load() {
    return $.getJSON('/api/merchant/restaurant')
      .done(function (data) {
        restaurant = data.restaurant;
        showStatus(restaurant);
        setSwitch(!restaurant.is_paused);
        fillProfile(restaurant, data.cuisines);
        // Other dashboard scripts (hours, later the menu) listen for this instead of loading again.
        $(document).trigger('merchant:loaded', [data]);
      })
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
        } else if (xhr.status === 403) {
          window.location.href = 'application-status.html';
        } else {
          $('#m-status').text(Gursha.errorMessage(xhr));
        }
      });
  }

  // The menu script fires this after a change: only the status line needs refreshing.
  $(document).on('merchant:menu-changed', function () {
    $.getJSON('/api/merchant/restaurant').done(function (data) {
      restaurant = data.restaurant;
      showStatus(restaurant);
    });
  });

  $switch.on('click', function () {
    const takingNow = $switch.attr('aria-checked') === 'true';
    $switch.prop('disabled', true);
    Gursha.post('/api/merchant/restaurant/pause', { paused: takingNow ? '1' : '0' })
      .done(function (data) {
        restaurant.is_paused = data.is_paused;
        setSwitch(!data.is_paused);
        showStatus(restaurant);
      })
      .always(function () {
        $switch.prop('disabled', false);
      });
  });

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    $ok.prop('hidden', true);
    if (!this.checkValidity()) {
      this.reportValidity();
      return;
    }
    $save.prop('disabled', true);
    Gursha.post('/api/merchant/restaurant', $form.serialize())
      .done(function (data) {
        $ok.text(data.changed.length ? 'Saved. Your changes are live.' : 'Nothing to save: no changes.').prop('hidden', false);
        load();
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      })
      .always(function () {
        $save.prop('disabled', false);
      });
  });

  load();
});