import { beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';

import { selectionStartsIn } from './selectionRange';

describe('selectionStartsIn', () => {
    const { document } = new Window();
    beforeAll(() => {
        document.body.innerHTML = `
            <div id="container"><p id="first">First paragraph</p><p id="last">Last paragraph</p></div>
            <p id="outside">Outside</p>`;
    });

    const element = (id: string): HTMLElement => {
        const found = document.getElementById(id);
        if (!found) throw new Error('fixture element missing');
        return found;
    };

    test('a selection inside the container belongs to it', () => {
        const range = document.createRange();
        range.selectNodeContents(element('first'));
        expect(selectionStartsIn(element('container'), range)).toBe(true);
    });

    test('a triple click on the last paragraph still belongs to the container', () => {
        const range = document.createRange();
        range.setStart(element('last').firstChild!, 0);
        range.setEnd(element('outside'), 0);
        expect(range.commonAncestorContainer).toBe(document.body);
        expect(selectionStartsIn(element('container'), range)).toBe(true);
    });

    test('a selection outside the container does not belong to it', () => {
        const range = document.createRange();
        range.selectNodeContents(element('outside'));
        expect(selectionStartsIn(element('container'), range)).toBe(false);
    });
});
