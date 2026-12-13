import { describe, expect, it } from 'vitest';
import { hindiNumber, sentences, toSpeech } from './spoken';

describe('spoken Hindi', () => {
  it('says amounts the way workers do', () => {
    expect(hindiNumber(800)).toBe('आठ सौ');
    expect(hindiNumber(1800)).toBe('अठारह सौ');
    expect(hindiNumber(1850)).toBe('अठारह सौ पचास');
    expect(hindiNumber(2000)).toBe('दो हज़ार');
    expect(hindiNumber(2050)).toBe('दो हज़ार पचास');
    expect(hindiNumber(12500)).toBe('बारह हज़ार पांच सौ');
    expect(hindiNumber(150000)).toBe('एक लाख पचास हज़ार');
    expect(hindiNumber(30)).toBe('तीस');
  });

  it('turns a screen reply into natural speech', () => {
    const screen = 'हो गया! रमेश (ठेकेदार) से अब ₹3,700 बाकी हैं (30 नव॰, 1 दिस॰ और आज)।';
    expect(toSpeech(screen, 'hi')).toBe('हो गया! रमेश से अब सैंतीस सौ रुपये बाकी हैं, तीस नवंबर, एक दिसंबर और आज।');
    expect(toSpeech("क्या यह सही है? 'हाँ' या 'नहीं' बोलिए।", 'hi')).toBe('क्या यह सही है? हाँ या नहीं बोलिए।');
    expect(toSpeech('आज — 1 दिन काम, ₹800 रोज़ — कमाई ₹800।', 'hi')).toBe('आज, एक दिन काम, आठ सौ रुपये रोज़, कमाई आठ सौ रुपये।');
  });

  it('splits replies into sentences', () => {
    expect(sentences('हो गया! हिसाब सेव हो गया। क्या यह सही है?')).toEqual(['हो गया!', 'हिसाब सेव हो गया।', 'क्या यह सही है?']);
  });
});
