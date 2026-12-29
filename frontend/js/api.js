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

  // Password and phone rules, the same as the API's (api/src/checks.php).
  const PASSWORD_MIN = 10;
  const COMMON_PASSWORD_WORDS = [
    'password', 'passwort', 'passe', 'qwerty', 'azerty', 'qwertz', 'iloveyou', 'welcome', 'admin',
    'administrator', 'letmein', 'login', 'monkey', 'dragon', 'football', 'baseball', 'soccer', 'princess',
    'sunshine', 'shadow', 'master', 'superman', 'batman', 'trustno', 'starwars', 'pokemon', 'whatever',
    'freedom', 'secret', 'changeme', 'default', 'abc', 'abcd', 'test', 'tester', 'guest', 'user', 'hello',
    'charlie', 'michael', 'jordan', 'jennifer', 'hunter', 'killer', 'computer', 'internet', 'samsung',
    'iphone', 'google', 'facebook', 'instagram', 'ciao', 'amore', 'tiamo', 'juventus', 'forzajuve',
    'napoli', 'forzanapoli', 'milan', 'forzamilan', 'inter', 'forzainter', 'roma', 'forzaroma', 'lazio',
    'italia', 'messina', 'sicilia', 'palermo', 'catania', 'gursha', 'food', 'pizza', 'delivery'
  ];
  const PASSWORD_SEQUENCES = [
    'abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiopasdfghjklzxcvbnm', 'qazwsxedcrfvtgbyhnujmikolp',
    '1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik9ol0p', '1q2w3e4r5t6y7u8i9o0p', 'azertyuiopqsdfghjklmwxcvbn'
  ];
  const PHONE_HELP = 'Enter a valid phone number, like +39 000 000 0000.';

  function isSequence(text) {
    if (text.length < 4) {
      return false;
    }
    return PASSWORD_SEQUENCES.some(function (row) {
      return row.indexOf(text) !== -1 || row.split('').reverse().join('').indexOf(text) !== -1;
    });
  }

  function personalWords(values) {
    const words = [];
    values.forEach(function (value) {
      String(value || '').toLowerCase().split('@')[0].split(/[^\p{L}\p{N}]+/u).forEach(function (part) {
        if (part.length >= 3 && words.indexOf(part) === -1) {
          words.push(part);
        }
      });
    });
    return words;
  }

  // Returns why a new password would be easy to guess, or null when it is fine.
  function passwordProblem(password, personal) {
    const length = Array.from(password).length;
    if (length < PASSWORD_MIN) {
      return 'Your password needs at least ' + PASSWORD_MIN + ' characters.';
    }
    const lower = password.toLowerCase();
    const guessable = 'This password is easy to guess. Try three or four unrelated words.';
    if (new Set(Array.from(lower)).size < 5 || isSequence(lower)) {
      return guessable;
    }
    const core = lower.replace(/^[0-9 !?.,;:\-_*#@$%&+=~'"()[\]{}/\\|<>^]+|[0-9 !?.,;:\-_*#@$%&+=~'"()[\]{}/\\|<>^]+$/g, '')
      .replace(/[013457@$]/g, function (c) { return { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' }[c]; });
    if (core === '' || COMMON_PASSWORD_WORDS.indexOf(core) !== -1 || isSequence(core)) {
      return guessable;
    }
    const digits = lower.replace(/[^0-9]/g, '');
    if (digits.length >= 8 && digits.length >= length - 2 && isSequence(digits)) {
      return guessable;
    }
    if (personalWords(personal || []).some(function (word) { return lower.indexOf(word) !== -1; })) {
      return "Don't use your name or email in your password.";
    }
    return null;
  }

  // Italian numbers only; returns "+39 347 123 4567", or null.
  function italianPhone(input) {
    let digits = String(input).replace(/[\s.\-/()]/g, '');
    if (digits.indexOf('+39') === 0) {
      digits = digits.slice(3);
    } else if (digits.indexOf('0039') === 0) {
      digits = digits.slice(4);
    } else if (digits.indexOf('39') === 0 && digits.length > 10) {
      digits = digits.slice(2);
    }
    if (!/^(3[0-9]{8,9}|0[0-9]{5,10})$/.test(digits)) {
      return null;
    }
    const groups = digits.length === 10 || digits.length === 9
      ? [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)]
      : [digits.slice(0, 3), digits.slice(3)];
    return '+39 ' + groups.join(' ');
  }

  // The hint under a field: the one it already names in aria-describedby, or a new one.
  function hintFor($field) {
    const ids = ($field.attr('aria-describedby') || '').split(/\s+/);
    const $existing = ids.length && ids[0] ? $('#' + ids[0]) : $();
    if ($existing.length) {
      if ($existing.data('original') === undefined) {
        $existing.data('original', $existing.text());
      }
      return $existing;
    }
    const id = $field.attr('id') + '-check';
    const $hint = $('<p class="field-hint" hidden></p>').attr('id', id).data('original', '');
    $field.after($hint).attr('aria-describedby', id);
    return $hint;
  }

  function showHint($field, text, state) {
    const $hint = hintFor($field);
    const shown = text || $hint.data('original');
    $hint.text(shown).prop('hidden', !shown)
      .toggleClass('is-error', state === 'error').toggleClass('is-good', state === 'good');
    $field.attr('aria-invalid', state === 'error' ? 'true' : null);
  }

  function personalFor($field) {
    const $form = $field.closest('form');
    return [$form.find('[name="name"]').val(), $form.find('[name="email"]').val()];
  }

  function checkPassword($field, submitting) {
    const value = $field.val();
    if (value === '' && !submitting) {
      showHint($field, '', null);
      return true;
    }
    const problem = passwordProblem(value, personalFor($field));
    if (problem === null) {
      showHint($field, '✓ Good password.', 'good');
      return true;
    }
    // While typing, a short password is just "keep going"; the warning comes on submit.
    const tooShort = Array.from(value).length < PASSWORD_MIN;
    showHint($field, tooShort && !submitting ? '' : problem, tooShort && !submitting ? null : 'error');
    return false;
  }

  function checkPhone($field, submitting) {
    const value = $.trim($field.val());
    if (value === '') {
      const missing = submitting && $field.prop('required');
      showHint($field, missing ? PHONE_HELP : '', missing ? 'error' : null);
      return !missing;
    }
    const phone = italianPhone(value);
    if (phone === null) {
      showHint($field, PHONE_HELP, 'error');
      return false;
    }
    $field.val(phone);
    showHint($field, '', null);
    return true;
  }

  // Success messages fade out a few seconds after they appear.
  const MESSAGE_MS = 5000;
  function fadeLater(element) {
    clearTimeout(element.fadeTimer);
    $(element).removeClass('is-leaving');
    element.fadeTimer = setTimeout(function () {
      $(element).addClass('is-leaving');
      element.fadeTimer = setTimeout(function () {
        $(element).prop('hidden', true).removeClass('is-leaving');
      }, 300);
    }, MESSAGE_MS);
  }

  $(function () {
    const NEW_PASSWORD = 'input[autocomplete="new-password"]:not(#repeat)';
    $('input[type="tel"]').each(function () {
      if (!this.placeholder) {
        this.placeholder = '+39 000 000 0000';
      }
    });
    $(document).on('input', NEW_PASSWORD, function () { checkPassword($(this), false); });
    $(document).on('change', 'input[type="tel"]', function () { checkPhone($(this), false); });
    // Clears the error as soon as the number is right, so nothing moves when the field loses focus.
    $(document).on('input', 'input[type="tel"][aria-invalid="true"]', function () {
      if (italianPhone($.trim(this.value)) !== null) {
        showHint($(this), '', null);
      }
    });

    // Runs before the page's own submit handler, so a weak password or bad phone never gets sent.
    document.addEventListener('submit', function (event) {
      let $bad = $();
      $(event.target).find(NEW_PASSWORD + ', input[type="tel"]').each(function () {
        const $field = $(this);
        const ok = $field.is('[type="tel"]') ? checkPhone($field, true) : checkPassword($field, true);
        if (!ok && !$bad.length) {
          $bad = $field;
        }
      });
      if ($bad.length) {
        event.preventDefault();
        event.stopPropagation();
        $bad.trigger('focus');
      }
    }, true);

    const observer = new MutationObserver(function (changes) {
      changes.forEach(function (change) {
        const element = change.target.nodeType === 1 ? change.target : change.target.parentElement;
        if (element && $(element).is('p.form-ok, p.form-success') && !element.hidden) {
          fadeLater(element);
        }
      });
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  });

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
    safePage: safePage,
    passwordProblem: passwordProblem,
    italianPhone: italianPhone
  };
})();