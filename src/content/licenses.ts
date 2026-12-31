// 배포물에 함께 담아야 하는 오픈소스 고지
import blackHan from '../assets/fonts/BlackHanSans-OFL.txt?raw';
import plex from '../assets/fonts/IBMPlexSansKR-OFL.txt?raw';

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

export interface License {
  name: string;
  use: string;
  kind: string;
  text: string;
}
export const LICENSES: License[] = [
  { name: 'three.js', use: '3D 그래픽', kind: 'MIT', text: `Copyright © 2010-2026 three.js authors\n\n${MIT}` },
  { name: 'Preact', use: '화면 구성', kind: 'MIT', text: `Copyright (c) 2015-present Jason Miller\n\n${MIT}` },
  { name: 'IBM Plex Sans KR', use: '본문 글꼴', kind: 'SIL OFL 1.1', text: plex },
  { name: 'Black Han Sans', use: '제목 글꼴', kind: 'SIL OFL 1.1', text: blackHan },
];
