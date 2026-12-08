import nextVitals from 'eslint-config-next/core-web-vitals';

const nextBase = {
  ...nextVitals[0],
  rules: {
    ...nextVitals[0].rules,
    'react-hooks/set-state-in-effect': 'warn',
    'react-hooks/purity': 'warn',
    'react-hooks/immutability': 'warn',
  },
};

export default [
  nextBase,
  ...nextVitals.slice(1),
  { ignores: ['.next/**', 'out/**', 'node_modules/**', 'coverage/**', 'test-results/**'] },
];
