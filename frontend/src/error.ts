import './styles/error.scss';
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import './default';

gsap.registerPlugin(SplitText);

window.addEventListener('load', () => {
    anime();
});

function anime() {
    const errorTextSplit = SplitText.create('h1', { type: 'words,chars' });
    const errorDetailSplit = SplitText.create('p', { type: 'words,chars' });
    gsap.timeline()
        .from(errorTextSplit.chars, {
            duration: 0.5,
            y: 22,
            opacity: 0,
            stagger: 0.018,
            ease: 'power3.out',
        })
        .from(
            errorDetailSplit.chars,
            {
                duration: 0.4,
                y: 12,
                opacity: 0,
                stagger: 0.01,
                ease: 'power2.out',
            },
            '-=0.2',
        );
}
