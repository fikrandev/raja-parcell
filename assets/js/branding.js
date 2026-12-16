const RajaBranding = {
    settings: null,

    async getSettings() {
        if (this.settings) return this.settings;

        const result = await API.get('/settings/get.php');
        this.settings = result.success ? result.data : {};
        return this.settings;
    },

    applyImage(container, imageUrl, altText) {
        if (!container || !imageUrl) return false;

        container.innerHTML = `<img src="${imageUrl}" alt="${altText}" style="width:100%;height:100%;object-fit:contain;display:block;">`;
        return true;
    },

    async apply(options = {}) {
        const settings = await this.getSettings();
        const logoUrl = settings.logo || '';
        const faviconUrl = settings.favicon || '';

        if (options.loginLogoSelector && logoUrl) {
            this.applyImage(document.querySelector(options.loginLogoSelector), logoUrl, 'Logo Raja Parcel');
        }

        if (options.sidebarLogoSelector && logoUrl) {
            this.applyImage(document.querySelector(options.sidebarLogoSelector), logoUrl, 'Logo Raja Parcel');
        }

        if (options.faviconSelector && faviconUrl) {
            const faviconEl = document.querySelector(options.faviconSelector);
            if (faviconEl) faviconEl.href = faviconUrl;
        }
    }
};
