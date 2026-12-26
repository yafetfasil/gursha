'use strict';

// Menu editor (BR-23, BR-26): sections, dishes, the sold-out switch, and removing dishes.
// After every change it reloads the menu and fires "merchant:menu-changed" so the status line updates.
$(function () {
  const $sections = $('#menu-sections');
  const $menuError = $('#menu-error');
  const dishDialog = document.getElementById('dish-dialog');
  const renameDialog = document.getElementById('rename-dialog');
  const confirmDialog = document.getElementById('confirm-dialog');
  let categories = [];
  let editing = null;      // dish id being edited, or null for a new dish
  let renaming = null;     // section id being renamed
  let confirmAction = null;

  function showError(message) {
    $menuError.text(message).prop('hidden', false);
  }

  function changed() {
    $(document).trigger('merchant:menu-changed');
    load();
  }

  function render() {
    $sections.empty();
    categories.forEach(function (category) {
      const $section = Gursha.fromTemplate('section-template');
      $section.attr('data-id', category.id);
      $section.find('.menu-section-name').text(category.name);
      $section.find('.menu-empty').prop('hidden', category.items.length > 0);
      $section.find('.js-delete-section').prop('hidden', category.items.length > 0);
      const $list = $section.find('.dish-admin-list');
      category.items.forEach(function (item) {
        const $dish = Gursha.fromTemplate('dish-admin-template');
        $dish.attr('data-id', item.id).toggleClass('is-sold-out', !item.is_available);
        $dish.find('.dish-admin-name').text(item.name);
        $dish.find('.dish-admin-desc').text(item.description || '');
        $dish.find('.dish-admin-price').text(Gursha.euros(item.price_cents));
        $dish.find('.js-available')
          .attr('aria-checked', String(item.is_available))
          .attr('aria-label', 'Available: ' + item.name);
        $list.append($dish);
      });
      $sections.append($section);
    });
  }

  function load() {
    $.getJSON('/api/merchant/menu')
      .done(function (data) {
        categories = data.categories;
        render();
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      });
  }

  function findItem(id) {
    for (const category of categories) {
      const item = category.items.find(function (i) { return i.id === id; });
      if (item) {
        return { item: item, categoryId: category.id };
      }
    }
    return null;
  }

  // Every dialog's Cancel button just closes it.
  $('.modal .js-cancel').on('click', function () {
    this.closest('dialog').close();
  });

  // ---- Sections ----
  $('#category-form').on('submit', function (event) {
    event.preventDefault();
    $menuError.prop('hidden', true);
    if (!this.checkValidity()) {
      this.reportValidity();
      return;
    }
    const form = this;
    Gursha.post('/api/merchant/categories', $(form).serialize())
      .done(function () {
        form.reset();
        changed();
      })
      .fail(function (xhr) { showError(Gursha.errorMessage(xhr)); });
  });

  $sections.on('click', '.js-rename', function () {
    const $section = $(this).closest('.menu-section');
    renaming = $section.attr('data-id');
    $('#r-name').val($section.find('.menu-section-name').text());
    $('#rename-form .form-error').prop('hidden', true);
    renameDialog.showModal();
  });

  $('#rename-form').on('submit', function (event) {
    event.preventDefault();
    if (!this.checkValidity()) {
      this.reportValidity();
      return;
    }
    const $error = $(this).find('.form-error');
    Gursha.post('/api/merchant/categories/' + renaming, $(this).serialize())
      .done(function () {
        renameDialog.close();
        changed();
      })
      .fail(function (xhr) { $error.text(Gursha.errorMessage(xhr)).prop('hidden', false); });
  });

  // A small "are you sure?" dialog used for deleting sections and removing dishes.
  function askConfirm(title, text, yesLabel, action) {
    $('#confirm-title').text(title);
    $('#confirm-text').text(text);
    $('#confirm-yes').text(yesLabel);
    confirmAction = action;
    confirmDialog.showModal();
  }

  $('#confirm-form').on('submit', function (event) {
    event.preventDefault();
    confirmDialog.close();
    if (confirmAction) {
      confirmAction();
    }
  });

  $sections.on('click', '.js-delete-section', function () {
    const $section = $(this).closest('.menu-section');
    const id = $section.attr('data-id');
    askConfirm('Delete this section?', '“' + $section.find('.menu-section-name').text() + '” is empty and will be removed.', 'Delete', function () {
      Gursha.post('/api/merchant/categories/' + id + '/delete', {})
        .done(changed)
        .fail(function (xhr) { showError(Gursha.errorMessage(xhr)); });
    });
  });

  // ---- Dishes ----
  function openDishDialog(categoryId, item) {
    editing = item ? item.id : null;
    const $select = $('#d-category').empty();
    categories.forEach(function (c) {
      $('<option>').val(c.id).text(c.name).appendTo($select);
    });
    $select.val(String(categoryId));
    $('#dish-dialog-title').text(item ? 'Edit dish' : 'Add dish');
    $('#d-name').val(item ? item.name : '');
    $('#d-description').val(item ? (item.description || '') : '');
    $('#d-price').val(item ? (item.price_cents / 100).toFixed(2) : '');
    $('#dish-form .form-error').prop('hidden', true);
    dishDialog.showModal();
    $('#d-name').trigger('focus');
  }

  $sections.on('click', '.js-add-dish', function () {
    openDishDialog($(this).closest('.menu-section').attr('data-id'), null);
  });

  $sections.on('click', '.js-edit', function () {
    const found = findItem(Number($(this).closest('.dish-admin').attr('data-id')));
    openDishDialog(found.categoryId, found.item);
  });

  $('#dish-form').on('submit', function (event) {
    event.preventDefault();
    if (!this.checkValidity()) {
      this.reportValidity();
      return;
    }
    const $error = $(this).find('.form-error');
    const url = editing === null ? '/api/merchant/items' : '/api/merchant/items/' + editing;
    Gursha.post(url, $(this).serialize())
      .done(function () {
        dishDialog.close();
        changed();
      })
      .fail(function (xhr) { $error.text(Gursha.errorMessage(xhr)).prop('hidden', false); });
  });

  $sections.on('click', '.js-available', function () {
    const $button = $(this);
    const id = $button.closest('.dish-admin').attr('data-id');
    const nowAvailable = $button.attr('aria-checked') === 'true';
    $button.prop('disabled', true);
    Gursha.post('/api/merchant/items/' + id + '/availability', { available: nowAvailable ? '0' : '1' })
      .done(changed)
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
        $button.prop('disabled', false);
      });
  });

  $sections.on('click', '.js-archive', function () {
    const $dish = $(this).closest('.dish-admin');
    const id = $dish.attr('data-id');
    askConfirm('Remove this dish?', '“' + $dish.find('.dish-admin-name').text() +
      '” disappears from your menu. Past orders will still show it.', 'Remove', function () {
      Gursha.post('/api/merchant/items/' + id + '/archive', {})
        .done(changed)
        .fail(function (xhr) { showError(Gursha.errorMessage(xhr)); });
    });
  });

  load();
});