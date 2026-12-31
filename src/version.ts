declare const __VERSION__: string;

/** Set by the build, `dev` when started locally. */
export const VERSION = __VERSION__;

declare const __DOWNLOAD_SIZE__: string;
/** Size of the packed Windows program, for example `9.8 MB`. Only known when the website is published. */
export const DOWNLOAD_SIZE = __DOWNLOAD_SIZE__;
