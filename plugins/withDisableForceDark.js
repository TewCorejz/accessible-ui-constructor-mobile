const { withAndroidStyles } = require('expo/config-plugins');

/**
 * Отключает «принудительную тёмную тему» Android/MIUI (Force dark): иначе система
 * перекрашивает приложение поверх наших цветов, и светлая тема не включается.
 */
module.exports = function withDisableForceDark(config) {
  return withAndroidStyles(config, (cfg) => {
    const styles = cfg.modResults.resources.style ?? [];
    const appTheme = styles.find((s) => s.$.name === 'AppTheme');
    if (appTheme) {
      appTheme.item = (appTheme.item ?? []).filter((i) => i.$.name !== 'android:forceDarkAllowed');
      appTheme.item.push({ $: { name: 'android:forceDarkAllowed' }, _: 'false' });
    }
    return cfg;
  });
};
