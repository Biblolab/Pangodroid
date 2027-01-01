const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Network access for release builds:
 *  - Allows cleartext (http://) so the app can reach Pangolin servers on a
 *    local network without being blocked by Android 9+.
 *  - Sets up a network security config that trusts both system CAs and
 *    user-installed CAs, so HTTPS works with Pangolin servers using a
 *    custom or self-signed certificate (Android ignores user CAs by default).
 *
 * Configured in app.json under `plugins` as "./plugins/withCleartextTraffic".
 * The changes are also committed directly in android/ because CI does not run prebuild.
 */

const NETWORK_SECURITY_CONFIG = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system"/>
            <certificates src="user"/>
        </trust-anchors>
    </base-config>
</network-security-config>
`;

module.exports = function withCleartextTraffic(config) {
  config = withAndroidManifest(config, async (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (application) {
      application.$['android:usesCleartextTraffic'] = 'true';
      application.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    }
    return config;
  });

  config = withDangerousMod(config, [
    'android',
    async (config) => {
      const filePath = path.join(
        config.modRequest.platformProjectRoot,
        'app/src/main/res/xml/network_security_config.xml',
      );
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, NETWORK_SECURITY_CONFIG);
      return config;
    },
  ]);

  return config;
};
