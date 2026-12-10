export {};

// getReactNativePersistence is in the RN bundle but absent from browser types
declare module "firebase/auth" {
  export function getReactNativePersistence(storage: any): any;
}
