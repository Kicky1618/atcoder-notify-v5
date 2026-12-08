import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import './default';
import './styles/login.scss';

gsap.registerPlugin(SplitText);

window.addEventListener('load', () => {
    const splitText = new SplitText('h1', {
        type: 'chars',
        linesClass: 'lineChildren',
    });
    gsap.from(splitText.chars, {
        duration: 0.5,
        y: 20,
        opacity: 0,
        stagger: 0.018,
        ease: 'power3.out',
    });
    gsap.from('#login-form form, #login-form .error-message, #register_link, #login_link', {
        duration: 0.4,
        y: 12,
        opacity: 0,
        stagger: 0.07,
        delay: 0.15,
        ease: 'power2.out',
    });
});
