import { IsString, Length } from 'class-validator';

export class SubscribeDmDto {
  @IsString() peerId!: string; // người còn lại (u2 nếu bạn là u1)
}

export class SendDmDto {
  @IsString() to!: string;              // peerId
  @IsString() @Length(1, 2000) text!: string;
}
