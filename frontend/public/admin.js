for (const form of document.querySelectorAll('[data-publish-form]')) {
  form.addEventListener('submit', (event) => {
    if (form.dataset.submitting === 'true') {
      event.preventDefault();
      return;
    }

    form.dataset.submitting = 'true';
    const button = form.querySelector('[data-publish-button]');
    if (button instanceof HTMLButtonElement) {
      button.disabled = true;
      button.textContent = 'Публикуем…';
    }
  });
}
