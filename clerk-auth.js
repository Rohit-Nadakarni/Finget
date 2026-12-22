(() => {
  const authHost = document.querySelector('#clerk-auth');
  if (!authHost) return;

  let readyResolve;
  const clerkReady = new Promise((resolve) => {
    readyResolve = resolve;
  });
  let mountedUserButton;
  let renderedMode = '';

  function loadScript(src, attributes = {}) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';
      for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
      script.addEventListener('load', resolve, { once: true });
      script.addEventListener('error', () => reject(new Error('Could not load Clerk authentication.')), { once: true });
      document.head.append(script);
    });
  }

  function clearMountedUserButton() {
    if (!mountedUserButton) return;
    try {
      window.Clerk?.unmountUserButton(mountedUserButton);
    } catch {
      // The host can be cleared safely even if Clerk already removed its component.
    }
    mountedUserButton = undefined;
  }

  function renderAuthControls(clerk) {
    const mode = clerk.isSignedIn ? 'signed-in' : 'signed-out';
    if (mode === renderedMode) return;
    renderedMode = mode;
    clearMountedUserButton();
    authHost.replaceChildren();

    if (clerk.isSignedIn) {
      mountedUserButton = document.createElement('div');
      mountedUserButton.className = 'clerk-auth__user';
      authHost.append(mountedUserButton);
      clerk.mountUserButton(mountedUserButton);
      return;
    }

    authHost.innerHTML = '<button class="clerk-auth__button" id="clerk-sign-in" type="button">Sign in</button><button class="clerk-auth__button clerk-auth__button--primary" id="clerk-sign-up" type="button">Get started</button>';
    authHost.querySelector('#clerk-sign-in')?.addEventListener('click', () => clerk.openSignIn());
    authHost.querySelector('#clerk-sign-up')?.addEventListener('click', () => clerk.openSignUp());
  }

  async function openAuthFlow(flow) {
    const clerk = await clerkReady;
    if (!clerk) return false;
    await clerk[flow]();
    return Boolean(clerk.isSignedIn);
  }

  window.FinGetAuth = {
    get isSignedIn() {
      return Boolean(window.Clerk?.isSignedIn);
    },
    async ensureSignedIn() {
      const clerk = await clerkReady;
      if (!clerk) return false;
      if (clerk.isSignedIn) return true;
      await clerk.openSignIn();
      return Boolean(clerk.isSignedIn);
    },
    openSignIn() {
      return openAuthFlow('openSignIn');
    },
    openSignUp() {
      return openAuthFlow('openSignUp');
    },
  };

  async function initializeClerk() {
    try {
      const response = await fetch('/api/clerk-config', { cache: 'no-store' });
      const config = await response.json().catch(() => ({}));
      if (!response.ok || !config.publishableKey) {
        throw new Error(config.error || 'Clerk is not configured for this app.');
      }

      const encodedDomain = config.publishableKey.split('_')[2];
      if (!encodedDomain) throw new Error('The Clerk publishable key is invalid.');
      const clerkDomain = window.atob(encodedDomain).replace(/\$$/, '');
      const clerkBaseUrl = `https://${clerkDomain}`;

      await loadScript(`${clerkBaseUrl}/npm/@clerk/ui@1/dist/ui.browser.js`);
      await loadScript(`${clerkBaseUrl}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, {
        'data-clerk-publishable-key': config.publishableKey,
      });
      if (!window.Clerk) throw new Error('Clerk loaded without its browser SDK.');

      await window.Clerk.load({
        ui: { ClerkUI: window.__internal_ClerkUICtor },
      });
      window.Clerk.addListener(() => renderAuthControls(window.Clerk));
      renderAuthControls(window.Clerk);
      readyResolve(window.Clerk);
    } catch (error) {
      authHost.innerHTML = '<span class="clerk-auth__message" role="status">Account setup unavailable</span>';
      authHost.title = error.message || 'Clerk could not be loaded.';
      readyResolve(null);
    }
  }

  initializeClerk();
})();
