import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '.angular/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
