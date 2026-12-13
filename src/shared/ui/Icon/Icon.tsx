import type { SVGProps } from 'react'

export type IconName =
	| 'dot'
	| 'bat'
	| 'folder'
	| 'folderOpen'
	| 'folderPlus'
	| 'clock'
	| 'layers'
	| 'settings'
	| 'plus'
	| 'search'
	| 'panelLeftClose'
	| 'panelLeftOpen'
	| 'chevronDown'
	| 'chevronUp'
	| 'chevronRight'
	| 'globe'
	| 'zap'
	| 'send'
	| 'save'
	| 'trash'
	| 'copy'
	| 'check'
	| 'x'
	| 'alertCircle'
	| 'alertTriangle'
	| 'info'
	| 'code'
	| 'eye'
	| 'eyeOff'
	| 'pencil'
	| 'filePlus'
	| 'upload'
	| 'download'
	| 'cookie'
	| 'refresh'
	| 'paperclip'
	| 'externalLink'
	| 'maximize'
	| 'sliders'
	| 'hardDrive'
	| 'keyboard'

type Props = SVGProps<SVGSVGElement> & {
	name: IconName
	size?: number
}

export function Icon({ name, size = 16, ...rest }: Props) {
	const common = {
		width: size,
		height: size,
		viewBox: '0 0 24 24',
		fill: 'none',
		stroke: 'currentColor',
		strokeWidth: 1.75,
		strokeLinecap: 'round' as const,
		strokeLinejoin: 'round' as const,

		...rest,
	}

	switch (name) {
		case 'dot':
			return (
				<svg aria-hidden='true' {...common} stroke='none'>
					<circle cx='12' cy='12' r='12' />
				</svg>
			)
		case 'bat':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M3 10c2-3 4.5-4 7-2l2-3 2 3c2.5-2 5-1 7 2-1.5 2.5-3 3.5-4.5 3.5-.8 0-1.5-.4-2.1-1L12 17l-2.4-4.5c-.6.6-1.3 1-2.1 1C6 13.5 4.5 12.5 3 10z' />
				</svg>
			)
		case 'folder':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z' />
				</svg>
			)
		case 'folderOpen':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v2H8.5a2 2 0 0 0-1.9 1.4L4.5 18H5a2 2 0 0 1-2-2V7z' />
					<path d='M4.5 18h14.1a2 2 0 0 0 1.9-1.4l1.3-4.3A1 1 0 0 0 20.8 11H8.5a2 2 0 0 0-1.9 1.4L4.5 18z' />
				</svg>
			)
		case 'folderPlus':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z' />
					<line x1='12' y1='10' x2='12' y2='16' />
					<line x1='9' y1='13' x2='15' y2='13' />
				</svg>
			)
		case 'clock':
			return (
				<svg aria-hidden='true' {...common}>
					<circle cx='12' cy='12' r='9' />
					<polyline points='12 7 12 12 15.5 14' />
				</svg>
			)
		case 'layers':
			return (
				<svg aria-hidden='true' {...common}>
					<polygon points='12 3 2 8 12 13 22 8 12 3' />
					<polyline points='2 13 12 18 22 13' />
					<polyline points='2 18 12 23 22 18' />
				</svg>
			)
		case 'settings':
			return (
				<svg aria-hidden='true' {...common}>
					<circle cx='12' cy='12' r='3' />
					<path d='M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z' />
				</svg>
			)
		case 'plus':
			return (
				<svg aria-hidden='true' {...common}>
					<line x1='12' y1='5' x2='12' y2='19' />
					<line x1='5' y1='12' x2='19' y2='12' />
				</svg>
			)
		case 'search':
			return (
				<svg aria-hidden='true' {...common}>
					<circle cx='11' cy='11' r='7' />
					<line x1='21' y1='21' x2='16.65' y2='16.65' />
				</svg>
			)
		case 'panelLeftClose':
			return (
				<svg aria-hidden='true' {...common}>
					<rect x='3' y='3' width='18' height='18' rx='2' />
					<line x1='9' y1='3' x2='9' y2='21' />
					<path d='M16 9l-3 3 3 3' />
				</svg>
			)
		case 'panelLeftOpen':
			return (
				<svg aria-hidden='true' {...common}>
					<rect x='3' y='3' width='18' height='18' rx='2' />
					<line x1='9' y1='3' x2='9' y2='21' />
					<path d='M14 9l3 3-3 3' />
				</svg>
			)
		case 'chevronDown':
			return (
				<svg aria-hidden='true' {...common}>
					<polyline points='6 9 12 15 18 9' />
				</svg>
			)
		case 'chevronUp':
			return (
				<svg aria-hidden='true' {...common}>
					<polyline points='18 15 12 9 6 15' />
				</svg>
			)
		case 'chevronRight':
			return (
				<svg aria-hidden='true' {...common}>
					<polyline points='9 6 15 12 9 18' />
				</svg>
			)
		case 'globe':
			return (
				<svg aria-hidden='true' {...common}>
					<circle cx='12' cy='12' r='9' />
					<line x1='3' y1='12' x2='21' y2='12' />
					<path d='M12 3a14.5 14.5 0 0 0 0 18 14.5 14.5 0 0 0 0-18z' />
				</svg>
			)
		case 'zap':
			return (
				<svg aria-hidden='true' {...common}>
					<polygon points='13 2 3 14 12 14 11 22 21 10 12 10 13 2' />
				</svg>
			)
		case 'send':
			return (
				<svg aria-hidden='true' {...common}>
					<line x1='22' y1='2' x2='11' y2='13' />
					<polygon points='22 2 15 22 11 13 2 9 22 2' />
				</svg>
			)
		case 'save':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z' />
					<polyline points='17 21 17 13 7 13 7 21' />
					<polyline points='7 3 7 8 15 8' />
				</svg>
			)
		case 'trash':
			return (
				<svg aria-hidden='true' {...common}>
					<polyline points='3 6 5 6 21 6' />
					<path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' />
				</svg>
			)
		case 'copy':
			return (
				<svg aria-hidden='true' {...common}>
					<rect x='9' y='9' width='13' height='13' rx='2' ry='2' />
					<path d='M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' />
				</svg>
			)
		case 'check':
			return (
				<svg aria-hidden='true' {...common}>
					<polyline points='20 6 9 17 4 12' />
				</svg>
			)
		case 'x':
			return (
				<svg aria-hidden='true' {...common}>
					<line x1='18' y1='6' x2='6' y2='18' />
					<line x1='6' y1='6' x2='18' y2='18' />
				</svg>
			)
		case 'alertCircle':
			return (
				<svg aria-hidden='true' {...common}>
					<circle cx='12' cy='12' r='10' />
					<line x1='12' y1='8' x2='12' y2='12' />
					<line x1='12' y1='16' x2='12.01' y2='16' />
				</svg>
			)
		case 'alertTriangle':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z' />
					<line x1='12' y1='9' x2='12' y2='13' />
					<line x1='12' y1='17' x2='12.01' y2='17' />
				</svg>
			)
		case 'info':
			return (
				<svg aria-hidden='true' {...common}>
					<circle cx='12' cy='12' r='10' />
					<line x1='12' y1='16' x2='12' y2='12' />
					<line x1='12' y1='8' x2='12.01' y2='8' />
				</svg>
			)
		case 'code':
			return (
				<svg aria-hidden='true' {...common}>
					<polyline points='16 18 22 12 16 6' />
					<polyline points='8 6 2 12 8 18' />
				</svg>
			)
		case 'eye':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z' />
					<circle cx='12' cy='12' r='3' />
				</svg>
			)
		case 'eyeOff':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94' />
					<path d='M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19' />
					<line x1='1' y1='1' x2='23' y2='23' />
				</svg>
			)
		case 'pencil':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M12 20h9' />
					<path d='M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z' />
				</svg>
			)
		case 'filePlus':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' />
					<polyline points='14 2 14 8 20 8' />
					<line x1='12' y1='18' x2='12' y2='12' />
					<line x1='9' y1='15' x2='15' y2='15' />
				</svg>
			)
		case 'upload':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' />
					<polyline points='17 8 12 3 7 8' />
					<line x1='12' y1='3' x2='12' y2='15' />
				</svg>
			)
		case 'download':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' />
					<polyline points='7 10 12 15 17 10' />
					<line x1='12' y1='15' x2='12' y2='3' />
				</svg>
			)
		case 'cookie':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5' />
					<circle cx='8.5' cy='10.5' r='1' />
					<circle cx='10.5' cy='15.5' r='1' />
					<circle cx='15.5' cy='14.5' r='1' />
				</svg>
			)
		case 'refresh':
			return (
				<svg aria-hidden='true' {...common}>
					<polyline points='23 4 23 10 17 10' />
					<polyline points='1 20 1 14 7 14' />
					<path d='M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15' />
				</svg>
			)
		case 'paperclip':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48' />
				</svg>
			)
		case 'externalLink':
			return (
				<svg aria-hidden='true' {...common}>
					<path d='M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' />
					<polyline points='15 3 21 3 21 9' />
					<line x1='10' y1='14' x2='21' y2='3' />
				</svg>
			)
		case 'maximize':
			return (
				<svg aria-hidden='true' {...common}>
					<polyline points='15 3 21 3 21 9' />
					<polyline points='9 21 3 21 3 15' />
					<line x1='21' y1='3' x2='14' y2='10' />
					<line x1='3' y1='21' x2='10' y2='14' />
				</svg>
			)
		case 'sliders':
			return (
				<svg aria-hidden='true' {...common}>
					<line x1='4' y1='21' x2='4' y2='14' />
					<line x1='4' y1='10' x2='4' y2='3' />
					<line x1='12' y1='21' x2='12' y2='12' />
					<line x1='12' y1='8' x2='12' y2='3' />
					<line x1='20' y1='21' x2='20' y2='16' />
					<line x1='20' y1='12' x2='20' y2='3' />
					<line x1='1' y1='14' x2='7' y2='14' />
					<line x1='9' y1='8' x2='15' y2='8' />
					<line x1='17' y1='16' x2='23' y2='16' />
				</svg>
			)
		case 'hardDrive':
			return (
				<svg aria-hidden='true' {...common}>
					<line x1='22' y1='12' x2='2' y2='12' />
					<path d='M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z' />
					<line x1='6' y1='16' x2='6.01' y2='16' />
					<line x1='10' y1='16' x2='10.01' y2='16' />
				</svg>
			)
		case 'keyboard':
			return (
				<svg aria-hidden='true' {...common}>
					<rect x='2' y='4' width='20' height='16' rx='2' />
					<line x1='6' y1='9' x2='7' y2='9' />
					<line x1='10' y1='9' x2='11' y2='9' />
					<line x1='14' y1='9' x2='15' y2='9' />
					<line x1='18' y1='9' x2='18' y2='9' />
					<line x1='6' y1='13' x2='7' y2='13' />
					<line x1='10' y1='13' x2='11' y2='13' />
					<line x1='14' y1='13' x2='18' y2='13' />
					<line x1='7' y1='17' x2='17' y2='17' />
				</svg>
			)
	}
}
