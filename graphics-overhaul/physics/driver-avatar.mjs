// Opaque public asset key from an authenticated upload service. Never use
// arbitrary account URLs, email, Google photo URLs or private identifiers.
export function driverAvatarKey(value){
 return typeof value==='string'&&/^[a-zA-Z0-9_-]{16,80}$/.test(value)?value:null;
}
export const DRIVER_AVATAR_MAX_BYTES=5*1024*1024;
export const DRIVER_AVATAR_ACCEPT='image/jpeg,image/png,image/webp';
export function validateDriverAvatarUpload(file){
 if(!file||!DRIVER_AVATAR_ACCEPT.split(',').includes(file.type))throw new RangeError('Choose a JPEG, PNG or WebP image');
 if(!Number.isSafeInteger(file.size)||file.size<=0||file.size>DRIVER_AVATAR_MAX_BYTES)throw new RangeError('Profile picture must be 5 MB or less');
 return file;
}
// The trusted service still MUST decode, validate dimensions, strip metadata,
// re-encode to a small square, rate-limit, enforce ownership and moderate
// uploaded pictures. Client MIME/size validation is not security.
