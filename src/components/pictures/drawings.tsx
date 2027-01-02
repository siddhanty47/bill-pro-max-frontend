/** The drawings of the app, in the colours of the theme (`--pic-*`). Shown through `Picture`. */
import type { ReactNode } from 'react';
import m from './Picture.module.css';

export const DRAWINGS = {
  items: {
    box: '0 0 64 64',
    art: (
      <>
        <g className={m.up}>
          <rect x="8" y="6" width="9" height="52" rx="2" fill="var(--pic-st)" />
          <rect x="13.58" y="6" width="3.42" height="52" rx="1" fill="var(--pic-st2)" />
          <rect x="9.62" y="6" width="1.44" height="52" rx="1" fill="var(--pic-st3)" />
          <path d="M4 18h17l-2 9h-13z" fill="var(--pic-yel)" />
          <path d="M13 18h8l-2 9h-6z" fill="var(--pic-yel2)" />
          <path d="M4 34h17l-2 9h-13z" fill="var(--pic-yel)" />
          <path d="M13 34h8l-2 9h-6z" fill="var(--pic-yel2)" />
        </g>
        <g className={m.up}>
          <rect x="32.5" y="12" width="5" height="22.5" fill="var(--pic-st)" />
          <rect x="35.5" y="12" width="2" height="22.5" fill="var(--pic-st2)" />
          <rect x="30" y="28" width="10" height="26" rx="1" fill="var(--pic-red)" />
          <rect x="36.5" y="28" width="3.5" height="26" fill="var(--pic-red2)" />
          <rect x="26" y="23" width="18" height="8" rx="2" fill="var(--pic-yel)" />
          <rect x="23" y="8" width="24" height="4" rx="1" fill="var(--pic-st2)" />
          <rect x="23" y="54" width="24" height="4" rx="1" fill="var(--pic-st2)" />
        </g>
        <g className={m.up}>
          <circle cx="44" cy="50" r="5" fill="var(--pic-st2)" />
          <circle cx="43.2" cy="49.2" r="3.4" fill="var(--pic-st)" />
          <circle cx="44" cy="50" r="2.5" fill="var(--pic-road)" />
          <circle cx="54" cy="50" r="5" fill="var(--pic-st2)" />
          <circle cx="53.2" cy="49.2" r="3.4" fill="var(--pic-st)" />
          <circle cx="54" cy="50" r="2.5" fill="var(--pic-road)" />
          <circle cx="49" cy="41.3" r="5" fill="var(--pic-st2)" />
          <circle cx="48.2" cy="40.5" r="3.4" fill="var(--pic-st)" />
          <circle cx="49" cy="41.3" r="2.5" fill="var(--pic-road)" />
        </g>
      </>
    ),
  },
  parties: {
    box: '4 2 58 62',
    art: (
      <>
        <g className={m.up}>
          <rect x="34" y="16" width="24" height="46" rx="1" fill="var(--pic-con)" />
          <rect x="50" y="16" width="8" height="46" fill="var(--pic-con2)" />
          <rect x="39" y="22" width="6" height="6" fill="var(--pic-acc)" />
          <rect x="50" y="22" width="5" height="6" fill="var(--pic-acc)" />
          <rect x="39" y="33" width="6" height="6" fill="var(--pic-acc)" />
          <rect x="50" y="33" width="5" height="6" fill="var(--pic-acc)" />
          <rect x="39" y="44" width="6" height="6" fill="var(--pic-acc)" />
          <rect x="50" y="44" width="5" height="6" fill="var(--pic-acc)" />
        </g>
        <g className={m.slide}>
          <g transform="translate(22 62) scale(.62)">
            <path d="M-13 0v-26h10v26zM3 0v-26h10v26z" fill="var(--pic-roof)" />
            <path d="M-16 -24v-28q0-14 16-14t16 14v28z" fill="var(--pic-wall)" />
            <path d="M5 -24v-42q11 2 11 14v28z" fill="var(--pic-wall2)" />
            <g className={m.wave}>
              <path
                d="M-14 -56l-14 -16"
                fill="none"
                stroke="var(--pic-wall)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="-29" cy="-74" r="5" fill="var(--pic-skin)" />
            </g>
            <path
              d="M14 -56l8 22"
              fill="none"
              stroke="var(--pic-wall2)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="1" cy="-78" r="12" fill="var(--pic-skin)" />
            <path d="M-14 -80q1-16 15-16t15 16z" fill="var(--pic-yel)" />
            <rect x="-18" y="-82" width="38" height="5" rx="2" fill="var(--pic-yel)" />
          </g>
        </g>
      </>
    ),
  },
  challan: {
    box: '-10 -86 204 92',
    art: (
      <>
        <g className={m.drive}>
          <rect x="2" y="-26" width="182" height="8" rx="2" fill="var(--pic-st2)" />
          <rect x="-10" y="-64" width="134" height="8" rx="4" fill="var(--pic-st)" />
          <rect x="-10" y="-59" width="134" height="3" rx="1" fill="var(--pic-st2)" />
          <circle cx="122" cy="-60" r="4" fill="var(--pic-st2)" />
          <circle cx="122" cy="-60" r="2" fill="var(--pic-road)" />
          <rect x="-7" y="-55" width="134" height="8" rx="4" fill="var(--pic-st)" />
          <rect x="-7" y="-50" width="134" height="3" rx="1" fill="var(--pic-st2)" />
          <circle cx="125" cy="-51" r="4" fill="var(--pic-st2)" />
          <circle cx="125" cy="-51" r="2" fill="var(--pic-road)" />
          <rect x="-4" y="-46" width="134" height="8" rx="4" fill="var(--pic-st)" />
          <rect x="-4" y="-41" width="134" height="3" rx="1" fill="var(--pic-st2)" />
          <circle cx="128" cy="-42" r="4" fill="var(--pic-st2)" />
          <circle cx="128" cy="-42" r="2" fill="var(--pic-road)" />
          <rect x="-1" y="-37" width="134" height="8" rx="4" fill="var(--pic-st)" />
          <rect x="-1" y="-32" width="134" height="3" rx="1" fill="var(--pic-st2)" />
          <circle cx="131" cy="-33" r="4" fill="var(--pic-st2)" />
          <circle cx="131" cy="-33" r="2" fill="var(--pic-road)" />
          <rect x="24" y="-68" width="6" height="44" fill="var(--pic-yel2)" />
          <rect x="88" y="-68" width="6" height="44" fill="var(--pic-yel2)" />
          <rect x="0" y="-30" width="128" height="8" rx="2" fill="var(--pic-red)" />
          <rect x="0" y="-46" width="6" height="20" rx="1" fill="var(--pic-red)" />
          <rect x="122" y="-74" width="7" height="50" rx="1" fill="var(--pic-red2)" />
          <path d="M132-78h32q8 0 11 8l9 24q2 4 2 8v16h-54z" fill="var(--pic-yel)" />
          <path d="M132-36h54v14h-54z" fill="var(--pic-yel2)" />
          <path d="M144-70h18q5 0 7 5l7 19h-32z" fill="var(--pic-shut)" />
          <path d="M144-46l14-24h8l-14 24z" fill="var(--pic-pap)" opacity=".6" />
          <rect x="138" y="-40" width="10" height="3" rx="1" fill="var(--pic-roof)" />
          <rect x="178" y="-34" width="8" height="8" rx="2" fill="var(--pic-pap)" />
          <g className={m.wheel}>
            <circle cx="28" cy="-14" r="14" fill="var(--pic-roof)" />
            <circle cx="28" cy="-14" r="7" fill="var(--pic-st3)" />
            <rect x="26.5" y="-20" width="3" height="12" fill="var(--pic-st2)" />
            <rect x="22" y="-15.5" width="12" height="3" fill="var(--pic-st2)" />
          </g>
          <g className={m.wheel}>
            <circle cx="62" cy="-14" r="14" fill="var(--pic-roof)" />
            <circle cx="62" cy="-14" r="7" fill="var(--pic-st3)" />
            <rect x="60.5" y="-20" width="3" height="12" fill="var(--pic-st2)" />
            <rect x="56" y="-15.5" width="12" height="3" fill="var(--pic-st2)" />
          </g>
          <g className={m.wheel}>
            <circle cx="154" cy="-14" r="14" fill="var(--pic-roof)" />
            <circle cx="154" cy="-14" r="7" fill="var(--pic-st3)" />
            <rect x="152.5" y="-20" width="3" height="12" fill="var(--pic-st2)" />
            <rect x="148" y="-15.5" width="12" height="3" fill="var(--pic-st2)" />
          </g>
        </g>
      </>
    ),
  },
  agreement: {
    box: '0 0 64 64',
    art: (
      <>
        <g className={m.drop}>
          <g transform="translate(10 4)">
            <rect x="5" y="6" width="42" height="54" rx="5" fill="var(--pic-road)" opacity=".25" />
            <rect x="0" y="0" width="42" height="54" rx="5" fill="var(--pic-pap)" />
            <path d="M22 0h15q5 0 5 5v15z" fill="var(--pic-pap2)" />
            <rect x="7" y="9" width="20" height="4" rx="2" fill="var(--pic-acc)" />
            <rect x="7" y="18" width="28" height="3" rx="1" fill="var(--pic-pap2)" />
            <rect x="7" y="25" width="24" height="3" rx="1" fill="var(--pic-pap2)" />
          </g>
        </g>
        <g transform="translate(10 4)">
          <g className={m.sign}>
            <path
              d="M7 42q5-9 8 0t8-3 6 1"
              fill="none"
              stroke="var(--pic-pi)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          <g className={m.stamp}>
            <circle cx="33" cy="42" r="8" fill="var(--pic-red)" />
            <path
              d="M29 42l3 3 5-6"
              fill="none"
              stroke="var(--pic-pap)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </>
    ),
  },
  bill: {
    box: '0 0 64 64',
    art: (
      <>
        <g className={m.drop}>
          <g transform="translate(8 3)">
            <rect x="5" y="6" width="38" height="50" rx="5" fill="var(--pic-road)" opacity=".25" />
            <rect x="0" y="0" width="38" height="50" rx="5" fill="var(--pic-pap)" />
            <path d="M18 0h15q5 0 5 5v15z" fill="var(--pic-pap2)" />
            <text
              x="19"
              y="23"
              fontSize="21"
              fontWeight="800"
              textAnchor="middle"
              fill="var(--pic-wall2)"
            >
              ₹
            </text>
            <rect x="7" y="30" width="24" height="3" rx="1" fill="var(--pic-pap2)" />
            <rect x="7" y="37" width="18" height="3" rx="1" fill="var(--pic-pap2)" />
          </g>
        </g>
        <g className={m.drop}>
          <path d="M36 54v4.95q0 4.18 11 4.18t11-4.18v-4.95z" fill="var(--pic-yel2)" />
          <ellipse cx="47" cy="54" rx="11" ry="4.18" fill="var(--pic-yel)" />
        </g>
        <g className={m.drop}>
          <path d="M36 46.96v4.95q0 4.18 11 4.18t11-4.18v-4.95z" fill="var(--pic-yel2)" />
          <ellipse cx="47" cy="46.96" rx="11" ry="4.18" fill="var(--pic-yel)" />
        </g>
        <g className={m.drop}>
          <path d="M36 39.92v4.95q0 4.18 11 4.18t11-4.18v-4.95z" fill="var(--pic-yel2)" />
          <ellipse cx="47" cy="39.92" rx="11" ry="4.18" fill="var(--pic-yel)" />
        </g>
      </>
    ),
  },
  cuplock: {
    box: '0 0 120 90',
    art: (
      <>
        <rect x="10" y="80" width="100" height="5" rx="2" fill="var(--pic-soil2)" />
        <rect x="18" y="6" width="9" height="75" rx="2" fill="var(--pic-st)" />
        <rect x="23.58" y="6" width="3.42" height="75" rx="1" fill="var(--pic-st2)" />
        <rect x="19.62" y="6" width="1.44" height="75" rx="1" fill="var(--pic-st3)" />
        <path d="M14 18h17l-2 9h-13z" fill="var(--pic-yel)" />
        <path d="M23 18h8l-2 9h-6z" fill="var(--pic-yel2)" />
        <path d="M14 42h17l-2 9h-13z" fill="var(--pic-yel)" />
        <path d="M23 42h8l-2 9h-6z" fill="var(--pic-yel2)" />
        <path d="M14 66h17l-2 9h-13z" fill="var(--pic-yel)" />
        <path d="M23 66h8l-2 9h-6z" fill="var(--pic-yel2)" />
        <rect x="52" y="6" width="9" height="75" rx="2" fill="var(--pic-st)" />
        <rect x="57.58" y="6" width="3.42" height="75" rx="1" fill="var(--pic-st2)" />
        <rect x="53.62" y="6" width="1.44" height="75" rx="1" fill="var(--pic-st3)" />
        <path d="M48 18h17l-2 9h-13z" fill="var(--pic-yel)" />
        <path d="M57 18h8l-2 9h-6z" fill="var(--pic-yel2)" />
        <path d="M48 42h17l-2 9h-13z" fill="var(--pic-yel)" />
        <path d="M57 42h8l-2 9h-6z" fill="var(--pic-yel2)" />
        <path d="M48 66h17l-2 9h-13z" fill="var(--pic-yel)" />
        <path d="M57 66h8l-2 9h-6z" fill="var(--pic-yel2)" />
        <rect x="86" y="6" width="9" height="75" rx="2" fill="var(--pic-st)" />
        <rect x="91.58" y="6" width="3.42" height="75" rx="1" fill="var(--pic-st2)" />
        <rect x="87.62" y="6" width="1.44" height="75" rx="1" fill="var(--pic-st3)" />
        <path d="M82 18h17l-2 9h-13z" fill="var(--pic-yel)" />
        <path d="M91 18h8l-2 9h-6z" fill="var(--pic-yel2)" />
        <path d="M82 42h17l-2 9h-13z" fill="var(--pic-yel)" />
        <path d="M91 42h8l-2 9h-6z" fill="var(--pic-yel2)" />
        <path d="M82 66h17l-2 9h-13z" fill="var(--pic-yel)" />
        <path d="M91 66h8l-2 9h-6z" fill="var(--pic-yel2)" />
        <rect x="24" y="24" width="66" height="6" rx="2" fill="var(--pic-st)" />
        <rect x="24" y="28" width="66" height="2" fill="var(--pic-st2)" />
        <rect x="24" y="48" width="66" height="6" rx="2" fill="var(--pic-st)" />
        <rect x="24" y="52" width="66" height="2" fill="var(--pic-st2)" />
      </>
    ),
  },
  props: {
    box: '0 0 120 90',
    art: (
      <>
        <rect x="10" y="80" width="100" height="5" rx="2" fill="var(--pic-soil2)" />
        <rect x="30.5" y="22" width="5" height="28.35" fill="var(--pic-st)" />
        <rect x="33.5" y="22" width="2" height="28.35" fill="var(--pic-st2)" />
        <rect x="28" y="43.2" width="10" height="33.8" rx="1" fill="var(--pic-red)" />
        <rect x="34.5" y="43.2" width="3.5" height="33.8" fill="var(--pic-red2)" />
        <rect x="24" y="38.2" width="18" height="8" rx="2" fill="var(--pic-yel)" />
        <rect x="21" y="18" width="24" height="4" rx="1" fill="var(--pic-st2)" />
        <rect x="21" y="77" width="24" height="4" rx="1" fill="var(--pic-st2)" />
        <rect x="57.5" y="10" width="5" height="33.75" fill="var(--pic-st)" />
        <rect x="60.5" y="10" width="2" height="33.75" fill="var(--pic-st2)" />
        <rect x="55" y="36" width="10" height="41" rx="1" fill="var(--pic-red)" />
        <rect x="61.5" y="36" width="3.5" height="41" fill="var(--pic-red2)" />
        <rect x="51" y="31" width="18" height="8" rx="2" fill="var(--pic-yel)" />
        <rect x="48" y="6" width="24" height="4" rx="1" fill="var(--pic-st2)" />
        <rect x="48" y="77" width="24" height="4" rx="1" fill="var(--pic-st2)" />
        <rect x="84.5" y="30" width="5" height="24.75" fill="var(--pic-st)" />
        <rect x="87.5" y="30" width="2" height="24.75" fill="var(--pic-st2)" />
        <rect x="82" y="48" width="10" height="29" rx="1" fill="var(--pic-red)" />
        <rect x="88.5" y="48" width="3.5" height="29" fill="var(--pic-red2)" />
        <rect x="78" y="43" width="18" height="8" rx="2" fill="var(--pic-yel)" />
        <rect x="75" y="26" width="24" height="4" rx="1" fill="var(--pic-st2)" />
        <rect x="75" y="77" width="24" height="4" rx="1" fill="var(--pic-st2)" />
      </>
    ),
  },
  frames: {
    box: '0 0 120 90',
    art: (
      <>
        <rect x="10" y="80" width="100" height="5" rx="2" fill="var(--pic-soil2)" />
        <path
          d="M30 30L92 70M30 70L92 30"
          fill="none"
          stroke="var(--pic-st2)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M22 80V16q0-6 6-6h22q6 0 6 6V80"
          fill="none"
          stroke="var(--pic-red)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M22 33.8h34M22 60.4h34M33.56 12v22.4M44.44 12v22.4"
          fill="none"
          stroke="var(--pic-red2)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M66 80V16q0-6 6-6h22q6 0 6 6V80"
          fill="none"
          stroke="var(--pic-red)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M66 33.8h34M66 60.4h34M77.56 12v22.4M88.44 12v22.4"
          fill="none"
          stroke="var(--pic-red2)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ),
  },
  plates: {
    box: '0 0 120 90',
    art: (
      <>
        <rect x="10" y="80" width="100" height="5" rx="2" fill="var(--pic-soil2)" />
        <path d="M52 10l46-5v66l-46 9z" fill="var(--pic-st)" />
        <path d="M58 17l34-4v22l-34 5zM58 47l34-5v22l-34 6z" fill="var(--pic-st2)" />
        <rect x="16" y="71" width="40" height="9" rx="1" fill="var(--pic-st)" />
        <rect x="16" y="77" width="40" height="3" fill="var(--pic-st2)" />
        <rect x="24" y="71" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="32" y="71" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="40" y="71" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="48" y="71" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="16" y="61" width="40" height="9" rx="1" fill="var(--pic-st)" />
        <rect x="16" y="67" width="40" height="3" fill="var(--pic-st2)" />
        <rect x="24" y="61" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="32" y="61" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="40" y="61" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="48" y="61" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="16" y="51" width="40" height="9" rx="1" fill="var(--pic-st)" />
        <rect x="16" y="57" width="40" height="3" fill="var(--pic-st2)" />
        <rect x="24" y="51" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="32" y="51" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="40" y="51" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="48" y="51" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="16" y="41" width="40" height="9" rx="1" fill="var(--pic-st)" />
        <rect x="16" y="47" width="40" height="3" fill="var(--pic-st2)" />
        <rect x="24" y="41" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="32" y="41" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="40" y="41" width="2.5" height="9" fill="var(--pic-st2)" />
        <rect x="48" y="41" width="2.5" height="9" fill="var(--pic-st2)" />
      </>
    ),
  },
  pipes: {
    box: '0 0 120 90',
    art: (
      <>
        <rect x="10" y="80" width="100" height="5" rx="2" fill="var(--pic-soil2)" />
        <circle cx="30" cy="70" r="10" fill="var(--pic-st2)" />
        <circle cx="29.2" cy="69.2" r="8.4" fill="var(--pic-st)" />
        <circle cx="30" cy="70" r="5" fill="var(--pic-road)" />
        <circle cx="50" cy="70" r="10" fill="var(--pic-st2)" />
        <circle cx="49.2" cy="69.2" r="8.4" fill="var(--pic-st)" />
        <circle cx="50" cy="70" r="5" fill="var(--pic-road)" />
        <circle cx="70" cy="70" r="10" fill="var(--pic-st2)" />
        <circle cx="69.2" cy="69.2" r="8.4" fill="var(--pic-st)" />
        <circle cx="70" cy="70" r="5" fill="var(--pic-road)" />
        <circle cx="90" cy="70" r="10" fill="var(--pic-st2)" />
        <circle cx="89.2" cy="69.2" r="8.4" fill="var(--pic-st)" />
        <circle cx="90" cy="70" r="5" fill="var(--pic-road)" />
        <circle cx="40" cy="52.6" r="10" fill="var(--pic-st2)" />
        <circle cx="39.2" cy="51.8" r="8.4" fill="var(--pic-st)" />
        <circle cx="40" cy="52.6" r="5" fill="var(--pic-road)" />
        <circle cx="60" cy="52.6" r="10" fill="var(--pic-st2)" />
        <circle cx="59.2" cy="51.8" r="8.4" fill="var(--pic-st)" />
        <circle cx="60" cy="52.6" r="5" fill="var(--pic-road)" />
        <circle cx="80" cy="52.6" r="10" fill="var(--pic-st2)" />
        <circle cx="79.2" cy="51.8" r="8.4" fill="var(--pic-st)" />
        <circle cx="80" cy="52.6" r="5" fill="var(--pic-road)" />
        <circle cx="50" cy="35.2" r="10" fill="var(--pic-st2)" />
        <circle cx="49.2" cy="34.4" r="8.4" fill="var(--pic-st)" />
        <circle cx="50" cy="35.2" r="5" fill="var(--pic-road)" />
        <circle cx="70" cy="35.2" r="10" fill="var(--pic-st2)" />
        <circle cx="69.2" cy="34.4" r="8.4" fill="var(--pic-st)" />
        <circle cx="70" cy="35.2" r="5" fill="var(--pic-road)" />
        <circle cx="60" cy="17.8" r="10" fill="var(--pic-st2)" />
        <circle cx="59.2" cy="17" r="8.4" fill="var(--pic-st)" />
        <circle cx="60" cy="17.8" r="5" fill="var(--pic-road)" />
      </>
    ),
  },
  file: {
    box: '0 0 64 64',
    art: (
      <>
        <g transform="rotate(-7 24 32)">
          <g transform="translate(5 8)">
            <rect x="5" y="6" width="34" height="44" rx="5" fill="var(--pic-road)" opacity=".25" />
            <rect x="0" y="0" width="34" height="44" rx="5" fill="var(--pic-pap)" />
            <path d="M14 0h15q5 0 5 5v15z" fill="var(--pic-pap2)" />
            <rect x="0" y="0" width="34" height="10" rx="4" fill="var(--pic-leaf)" />
            <rect x="4" y="18" width="26" height="3" fill="var(--pic-pap2)" />
            <rect x="4" y="26" width="26" height="3" fill="var(--pic-pap2)" />
            <rect x="4" y="34" width="26" height="3" fill="var(--pic-pap2)" />
            <rect x="14" y="14" width="2" height="26" fill="var(--pic-pap2)" />
          </g>
        </g>
        <g transform="rotate(7 46 38)">
          <rect x="32" y="16" width="27" height="42" rx="5" fill="var(--pic-roof)" />
          <rect x="35" y="21" width="21" height="30" rx="1" fill="var(--pic-pap)" />
          <path
            d="M38 27q4-3 8 0t8 0"
            fill="none"
            stroke="var(--pic-wall)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M38 34q4-3 8 0t8 0"
            fill="none"
            stroke="var(--pic-wall)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M38 41q4-3 8 0t8 0"
            fill="none"
            stroke="var(--pic-wall)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="45.5" cy="54.5" r="1.8" fill="var(--pic-st3)" />
        </g>
      </>
    ),
  },
  paper: {
    box: '0 0 130 150',
    art: (
      <>
        <rect x="0" y="0" width="130" height="150" rx="8" fill="var(--pic-pap)" />
        <rect x="12" y="12" width="60" height="8" rx="3" fill="var(--pic-wall)" />
        <rect x="86" y="12" width="32" height="8" rx="3" fill="var(--pic-pap2)" />
        <path
          d="M14 36q7-7 14 0t14-1 14 1 18-1"
          fill="none"
          stroke="var(--pic-pi)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M100 36q6-6 14-1"
          fill="none"
          stroke="var(--pic-pi)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 54q7-7 14 0t14-1 14 1 10-1"
          fill="none"
          stroke="var(--pic-pi)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M100 54q6-6 14-1"
          fill="none"
          stroke="var(--pic-pi)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 72q7-7 14 0t14-1 14 1 18-1"
          fill="none"
          stroke="var(--pic-pi)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M100 72q6-6 14-1"
          fill="none"
          stroke="var(--pic-pi)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 90q7-7 14 0t14-1 14 1 10-1"
          fill="none"
          stroke="var(--pic-pi)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M100 90q6-6 14-1"
          fill="none"
          stroke="var(--pic-pi)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 108q7-7 14 0t14-1 14 1 18-1"
          fill="none"
          stroke="var(--pic-pi)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M100 108q6-6 14-1"
          fill="none"
          stroke="var(--pic-pi)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M70 134q12-14 20 0t20-4"
          fill="none"
          stroke="var(--pic-wall)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ),
  },
} satisfies Record<string, { box: string; art: ReactNode }>;
