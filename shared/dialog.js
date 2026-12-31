// Serialize notices so an asynchronous error cannot cover an unanswered prompt.
let dialogQueue = Promise.resolve();

function hakuDialog(kind, message, initial = '') {
  const result = dialogQueue.then(
    () =>
      new Promise((resolve) => {
        const dialog = document.createElement('dialog');
        dialog.className = 'haku-dialog';
        dialog.setAttribute('aria-labelledby', 'haku-message');
        dialog.innerHTML = `
          <form method="dialog">
            <strong>HAKU Extension</strong>
            <p id="haku-message"></p>
            <div class="haku-actions"></div>
          </form>`;
        dialog.querySelector('p').textContent = message;
        const actions = dialog.querySelector('.haku-actions');
        const input = document.createElement('input');
        if (kind === 'prompt') {
          input.setAttribute('aria-labelledby', 'haku-message');
          input.value = initial;
          input.autofocus = true;
          actions.before(input);
        }
        if (kind !== 'notice') {
          const cancel = document.createElement('button');
          cancel.type = 'button';
          cancel.textContent = t('cancel');
          cancel.autofocus = kind === 'confirm';
          cancel.onclick = () => dialog.close();
          actions.append(cancel);
        }
        const accept = document.createElement('button');
        accept.className = 'btn-primary';
        accept.value = 'accept';
        accept.textContent = kind === 'notice' ? t('close') : kind === 'prompt' ? t('save') : 'OK';
        actions.append(accept);
        dialog.onclose = () => {
          const accepted = dialog.returnValue === 'accept';
          dialog.remove();
          resolve(kind === 'prompt' ? (accepted ? input.value : null) : accepted);
        };
        document.body.append(dialog);
        dialog.showModal();
        if (kind === 'prompt') input.select();
      }),
  );
  dialogQueue = result.catch(() => {});
  return result;
}

const hakuNotice = (message) => hakuDialog('notice', message);
const hakuConfirm = (message) => hakuDialog('confirm', message);
const hakuPrompt = (message, initial) => hakuDialog('prompt', message, initial);
