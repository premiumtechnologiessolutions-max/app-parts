// Usage: npm run push:keys
// Prints a new key pair for browser notifications. Make it once per site: new keys end every existing subscription.
import { generateVAPIDKeys } from 'web-push';
const { publicKey, privateKey } = generateVAPIDKeys();
console.log(
  `VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\nVAPID_SUBJECT=https://your-site`,
);
