/* Tests of the shared color palette (getMenuTheme).
 */

import {getMenuTheme} from '../styles/MenuTheme';

const alpha = color => parseFloat(color.match(/[\d.]+\)$/)[0]);

describe('getMenuTheme', () => {
  afterEach(() => {
    global.isDarkMode = false;
  });

  it('gives tiles and tags a fill noticeable on a white screen in light mode', () => {
    global.isDarkMode = false;
    const theme = getMenuTheme();
    expect(theme.screen).toBe('#ffffff');
    expect(alpha(theme.chip)).toBeGreaterThanOrEqual(0.07);
  });

  it('keeps the input fields darker than the tiles in light mode', () => {
    global.isDarkMode = false;
    const theme = getMenuTheme();
    expect(alpha(theme.field)).toBeGreaterThan(alpha(theme.chip));
  });

  it('keeps the dark mode tiles unchanged', () => {
    global.isDarkMode = true;
    expect(getMenuTheme().chip).toBe('rgba(255,255,255,0.07)');
  });
});
