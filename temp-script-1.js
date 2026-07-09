
  // Loads a small open-source Nepali calendar conversion library without blocking the app.
  (async () => {
    try {
      const { adToBs } = await import("https://cdn.jsdelivr.net/npm/@sonill/nepali-dates/+esm");
      window.__nepaliAdToBs = adToBs;
    } catch (e) {
      console.error('Could not load the BS date conversion library; dates will show in AD instead.', e);
    }
    window.__bsLibReady = true;
    if (window.__onBsReady) window.__onBsReady();
  })();
