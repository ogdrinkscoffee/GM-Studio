import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'apps/web/dist/**/*', 'node_modules/**/*', 'target/**/*', 'server.ts']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
