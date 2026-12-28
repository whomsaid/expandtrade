import type { Auth, GoogleAuthProvider, UserCredential } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

let clientPromise: Promise<{ auth: Auth; provider: GoogleAuthProvider }> | null = null;

async function getFirebaseAuthClient() {
  if (!clientPromise) {
    clientPromise = Promise.all([import('firebase/app'), import('firebase/auth')])
      .then(([appMod, authMod]) => {
        const firebaseApp =
          appMod.getApps().length > 0 ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
        const auth = authMod.getAuth(firebaseApp);
        const provider = new authMod.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        return { auth, provider };
      })
      .catch((err) => {
        clientPromise = null;
        throw err;
      });
  }
  return clientPromise;
}

export function preloadFirebaseAuth() {
  void getFirebaseAuthClient().catch(() => {});
}

export async function signInWithGooglePopup(): Promise<UserCredential> {
  const [{ auth, provider }, { signInWithPopup }] = await Promise.all([
    getFirebaseAuthClient(),
    import('firebase/auth'),
  ]);
  return signInWithPopup(auth, provider);
}

export async function signOutFirebase(): Promise<void> {
  if (!clientPromise) return;
  try {
    const [{ auth }, { signOut }] = await Promise.all([
      getFirebaseAuthClient(),
      import('firebase/auth'),
    ]);
    await signOut(auth);
  } catch {
    // Ignore if Firebase Auth was not active
  }
}
