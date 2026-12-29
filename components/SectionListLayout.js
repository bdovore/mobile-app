/* Copyright 2021-2026 Joachim Pouderoux, Thomas Cohu & Association BDovore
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

// Layout of the items of a SectionList whose rows all have the same height
// (getItemLayout), so that it can scroll without measuring them. The list
// counts a header and a footer (always empty here) in addition to the rows
// of each section.
export function makeSectionListItemLayout({
  itemHeight,
  separatorHeight = 0,
  sectionHeaderHeight = 0,
}) {
  return (sections, index) => {
    let offset = 0;
    let position = index; // in the current section, 0 being its header
    for (const {data} of sections ?? []) {
      if (position === 0) {
        return {length: sectionHeaderHeight, offset, index};
      }
      offset += sectionHeaderHeight;
      if (position <= data.length) {
        offset += (position - 1) * (itemHeight + separatorHeight);
        return {length: itemHeight, offset, index};
      }
      // The separators are only between the rows
      offset +=
        data.length * itemHeight +
        Math.max(data.length - 1, 0) * separatorHeight;
      if (position === data.length + 1) {
        break;
      }
      position -= data.length + 2;
    }
    return {length: 0, offset, index};
  };
}

// Row of the item at a position among all the items of the sections, whose data
// are items or rows of items (see chunkSections): index of the row in the list
// (counting the headers and footers, as getItemLayout) and column of the item
export function getSectionRow(sections, position) {
  let left = position;
  let index = 0;
  for (const {data} of sections) {
    index++; // header
    for (const row of data) {
      const count = Array.isArray(row) ? row.length : 1;
      if (left < count) {
        return {index, column: left};
      }
      left -= count;
      index++;
    }
    index++; // footer
  }
  return null;
}
