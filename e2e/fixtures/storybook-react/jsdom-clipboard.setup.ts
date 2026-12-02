// Storybook 10.6.5 gives a play function its userEvent only when the window has a clipboard, which jsdom lacks.
Object.defineProperty(window.navigator, 'clipboard', {
  configurable: true,
  value: {},
});
