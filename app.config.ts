import { withEntitlementsPlist } from 'expo/config-plugins';
import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json holds the config; this only adds what comes from the environment.
// Google's iOS sign-in redirects to the reversed client ID, so the app registers it as an iOS URL
// scheme. It goes in the Info.plist directly, not in `scheme`, so "hourglass" stays the app's only
// link scheme (several make expo-router warn on every launch).
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const googleScheme = iosClientId?.split('.').reverse().join('.');

  const result: ExpoConfig = {
    ...config,
    name: config.name ?? 'Hourglass',
    slug: config.slug ?? 'hourglass',
    ios: {
      ...config.ios,
      infoPlist: {
        ...config.ios?.infoPlist,
        // Setting URL types here replaces Expo's own, so the app's schemes are listed again.
        ...(googleScheme && {
          CFBundleURLTypes: [
            { CFBundleURLSchemes: [config.scheme, config.ios?.bundleIdentifier].flat().filter(Boolean) },
            { CFBundleURLSchemes: [googleScheme] },
          ],
        }),
      },
    },
  };

  return process.env.IOS_PERSONAL_TEAM === '1' ? forPersonalTeam(result) : result;
};

// IOS_PERSONAL_TEAM=1 (set when running prebuild): a development build that a free Apple account can
// sign, for testing on a phone. Free accounts can't sign Sign in with Apple or push notifications, so
// both entitlements are dropped (local reminders don't need push; sign in with Google instead). Never
// use it for a release build.
function forPersonalTeam(config: ExpoConfig): ExpoConfig {
  // Registered before the plugins in app.json, so this runs after them and sees their entitlements.
  return withEntitlementsPlist({ ...config, ios: { ...config.ios, usesAppleSignIn: false } }, (mod) => {
    delete mod.modResults['aps-environment'];
    delete mod.modResults['com.apple.developer.applesignin'];
    return mod;
  });
}
