import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json holds the config; this only adds what comes from .env.local.
// Google's iOS sign-in redirects to the reversed client ID, so the app registers it as an iOS URL
// scheme. It goes in the Info.plist directly, not in `scheme`, so "hourglass" stays the app's only
// link scheme (several make expo-router warn on every launch).
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const googleScheme = iosClientId?.split('.').reverse().join('.');

  return {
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
};
