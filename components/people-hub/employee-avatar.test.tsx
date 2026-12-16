import {createElement,type ReactNode} from 'react';
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,cleanup,fireEvent} from '@testing-library/react';
import {EmployeeAvatar,employeePhotoUrl} from './employee-avatar';
vi.mock('@/lib/api',()=>({api:{defaults:{baseURL:'https://api.example.com/api/v1'}}}));
vi.mock('@/hooks/use-employee-file-preview',()=>({useEmployeeFilePreview:(source:string)=>({url:source,error:''})}));
vi.mock('@/components/ui/avatar',()=>({Avatar:({children}:{children:ReactNode})=><div>{children}</div>,AvatarImage:(props:object)=>createElement('img',props),AvatarFallback:({children}:{children:ReactNode})=><span>{children}</span>}));
afterEach(cleanup);
it('resolves bare avatar paths against the selected API storage without doubling the storage prefix',()=>{
 const path='profile-avatars/061bb602-a62b-4aad-927f-f705c653c8eb/6e1899ac-0f3d-49eb-87c0-e105ae3a8aaf.jpg';
 const url=`https://api.example.com/storage/${path}`;
 render(<EmployeeAvatar name="Usman Qadir" photo={path} sessionPhoto="https://cdn.example.com/session.jpg"/>);
 expect(screen.getByRole('img',{name:'Usman Qadir'})).toHaveAttribute('src',url);
 expect(employeePhotoUrl(`/storage/${path}`)).toBe(url);
 expect(employeePhotoUrl(url)).toBe(url);
 expect(employeePhotoUrl('javascript:alert(1)')).toBe('');
});
it('resolves the protected dashboard endpoint only on the configured API origin',()=>{
 const path='/api/v1/people-hub/ess/dashboard/employee-photo';
 expect(employeePhotoUrl(path)).toBe(`https://api.example.com${path}`);
 expect(employeePhotoUrl('people-hub/ess/dashboard/employee-photo')).toBe(`https://api.example.com${path}`);
 expect(employeePhotoUrl(`https://external.example.com${path}`)).toBe('');
});
it('uses the session photo when the profile response has no photo',()=>{render(<EmployeeAvatar name="Usman Qadir" sessionPhoto="https://cdn.example.com/session.jpg"/>);expect(screen.getByRole('img',{name:'Usman Qadir'})).toHaveAttribute('src','https://cdn.example.com/session.jpg');});
it('falls back from a failed profile image to the session photo, then initials without a retry loop',()=>{render(<EmployeeAvatar name="Usman Qadir" photo="https://cdn.example.com/profile.jpg" sessionPhoto="https://cdn.example.com/session.jpg"/>);fireEvent.error(screen.getByRole('img'));expect(screen.getByRole('img')).toHaveAttribute('src','https://cdn.example.com/session.jpg');fireEvent.error(screen.getByRole('img'));expect(screen.queryByRole('img')).not.toBeInTheDocument();expect(screen.getByText('UQ')).toBeInTheDocument();});
