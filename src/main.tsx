import * as solidWeb from 'solid-js/web';
import { render } from 'solid-js/web';
import App from './App.tsx';
import './index.css';

// Register a scoped Trusted Types policy strictly for SolidJS compile-time JSX templates
// so `require-trusted-types-for 'script'` never falls back to a permissive default policy.
const setSolidTrustedTypesPolicy = (
  solidWeb as typeof solidWeb & {
    setTrustedTypesPolicy?: (policy: { createHTML: (input: string) => unknown }) => void;
  }
).setTrustedTypesPolicy;

if (typeof window !== 'undefined' && typeof setSolidTrustedTypesPolicy === 'function') {
  const tt = (
    window as unknown as {
      trustedTypes?: {
        createPolicy?: (
          name: string,
          rules: { createHTML: (input: string) => string }
        ) => { createHTML: (input: string) => unknown };
      };
    }
  ).trustedTypes;
  if (tt && typeof tt.createPolicy === 'function') {
    try {
      const solidPolicy = tt.createPolicy('solid-template-html', {
        createHTML: (html: string) => html
      });
      setSolidTrustedTypesPolicy(solidPolicy);
    } catch {
      // Ignore if host CSP disallows this policy name
    }
  }
}

const root = document.getElementById('root');
if (root) {
  render(() => <App />, root);
}
