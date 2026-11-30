/* Copyright 2021-2025 Joachim Pouderoux, Thomas Cohu & Association BDovore
 *
 * Redistribution and use in source and binary forms, with or without modification,
 * are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its contributors
 *    may be used to endorse or promote products derived from this software without
 *    specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
 * ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
 * ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

// Dimensions of the grid cards, shared by the cards and the lists layouts.
// This module must not import any component (it is used by hooks and tests).

export const CoverRatio = 244 / 180;
export const GridCardPadding = 6;
export const GridCardVerticalPadding = 6;
export const GridTitleMargin = 6;
export const GridTitleHeight = 20;
export const GridDetailHeight = 18;

export function getCoverWidth(width) {
  return width - 2 * GridCardPadding;
}

// Height of a grid card: cards have a fixed height so that lists can provide
// getItemLayout and skip the measurement of their rows.
export function getGridItemHeight(width, nbDetails, fontScale = 1) {
  return (
    2 * GridCardVerticalPadding +
    getCoverWidth(width) * CoverRatio +
    GridTitleMargin +
    GridTitleHeight * fontScale +
    nbDetails * GridDetailHeight * fontScale
  );
}

// Number of detail lines displayed by AlbumGridItem below the title
export function albumGridDetailCount(showEditionDate = false) {
  return showEditionDate ? 2 : 1;
}

// Number of detail lines displayed by SerieItem in grid mode below the title
export function serieGridDetailCount() {
  return 2;
}

// Height of the search bar displayed as list header (see the list scrollToTop)
export const ListSearchHeaderHeight = 40;
