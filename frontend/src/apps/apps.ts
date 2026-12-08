import '../default';
import '../styles/apps.scss';
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(SplitText);

window.addEventListener('load', () => {
    const splitText = new SplitText('#main_container > h1', {
        type: 'chars',
        linesClass: 'lineChildren',
    });
    const splitTextDetails = new SplitText('#apps_detail', {
        type: 'words',
        linesClass: 'lineChildren',
    });
    gsap.from(splitText.chars, {
        duration: 0.55,
        y: 24,
        opacity: 0,
        stagger: 0.018,
        ease: 'power3.out',
    });
    gsap.from(splitTextDetails.words, {
        duration: 0.45,
        y: 14,
        opacity: 0,
        stagger: 0.025,
        delay: 0.18,
        ease: 'power2.out',
    });
    gsap.from('.app-container', {
        duration: 0.45,
        opacity: 0,
        stagger: 0.08,
        y: 20,
        delay: 0.28,
        ease: 'power2.out',
    });
});
