module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  moduleNameMapper: {
    '^@dynamosearch/shared$': '<rootDir>/../../packages/shared/src/index.ts',
  },
};
