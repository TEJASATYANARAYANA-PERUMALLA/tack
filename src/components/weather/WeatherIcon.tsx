import { useState } from 'react';
import {
  Sun,
  Moon,
  CloudSun,
  CloudMoon,
  Cloud,
  CloudFog,
  CloudDrizzle,
  CloudRain,
  CloudSnow,
  CloudLightning,
  Thermometer,
} from 'lucide-react';
import type { WeatherCategory } from '../../utils/weatherFormat';

interface WeatherIconProps {
  category: WeatherCategory;
  isDay?: boolean;
  iconUrl?: string | null;
  alt?: string;
  className?: string;
}

export function WeatherIcon({
  category,
  isDay = true,
  iconUrl,
  alt = '',
  className = 'w-6 h-6',
}: WeatherIconProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (iconUrl && !imgFailed && iconUrl.startsWith('https://maps.gstatic.com/weather/')) {
    return (
      <img
        src={iconUrl}
        alt={alt}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`${className} object-contain`}
      />
    );
  }

  switch (category) {
    case 'clear':
      return isDay ? (
        <Sun className={`${className} text-amber-500`} aria-hidden="true" />
      ) : (
        <Moon className={`${className} text-indigo-300`} aria-hidden="true" />
      );
    case 'partly_cloudy':
      return isDay ? (
        <CloudSun className={`${className} text-amber-500`} aria-hidden="true" />
      ) : (
        <CloudMoon className={`${className} text-slate-300`} aria-hidden="true" />
      );
    case 'cloudy':
      return <Cloud className={`${className} text-slate-500`} aria-hidden="true" />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-400`} aria-hidden="true" />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-sky-500`} aria-hidden="true" />;
    case 'rain':
    case 'showers':
    case 'freezing_rain':
      return <CloudRain className={`${className} text-blue-600`} aria-hidden="true" />;
    case 'snow':
      return <CloudSnow className={`${className} text-sky-400`} aria-hidden="true" />;
    case 'thunderstorm':
      return <CloudLightning className={`${className} text-indigo-600`} aria-hidden="true" />;
    default:
      return <Thermometer className={`${className} text-slate-400`} aria-hidden="true" />;
  }
}
