import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';

type Slide = {
  src: string;
  alt: string;
};

type Props = {
  slides: Slide[];
};

export default function HeroSlider({ slides }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || isPaused) return;

    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % slides.length);
    }, 6000);

    return () => window.clearInterval(timer);
  }, [isPaused, slides.length]);

  const show = (index: number) => setActiveIndex((index + slides.length) % slides.length);

  return (
    <div
      className="hero-slider"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
    >
      <div className="hero-slides" aria-live="off">
        {slides.map((slide, index) => (
          <img
            className={index === activeIndex ? 'active' : ''}
            src={slide.src}
            alt={slide.alt}
            aria-hidden={index !== activeIndex}
            fetchPriority={index === 0 ? 'high' : 'auto'}
            loading={index === 0 ? 'eager' : 'lazy'}
            key={slide.src}
          />
        ))}
      </div>

      <div className="hero-slider-controls">
        <button type="button" onClick={() => show(activeIndex - 1)} aria-label="Предыдущий слайд">
          <ChevronLeft aria-hidden="true" />
        </button>
        <div className="hero-slider-dots" aria-label="Выбор слайда">
          {slides.map((slide, index) => (
            <button
              className={index === activeIndex ? 'active' : ''}
              type="button"
              onClick={() => show(index)}
              aria-label={`Показать слайд ${index + 1}`}
              aria-current={index === activeIndex ? 'true' : undefined}
              key={slide.src}
            />
          ))}
        </div>
        <button type="button" onClick={() => show(activeIndex + 1)} aria-label="Следующий слайд">
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
