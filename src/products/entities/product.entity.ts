import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { Document } from 'mongoose';

export type ProductDocument = HydratedDocument<Product>;

@Schema({ timestamps: true, // เพิ่มวันที่สร้าง/แก้ไขให้อัตโนมัติ
  toJSON: {
    virtuals: true,
    transform: (doc, ret: any) => { // 1. ใส่ : any ให้กับ ret ตรงนี้
      // 2. ตรวจสอบ Property ผ่าน ret ที่เป็น any จะทำให้ Error ts(2339) หายไป
      if (ret.imageUrl && !ret.imageUrl.startsWith('http')) {
        ret.imageUrl = `http://localhost:3000/uploads/${ret.imageUrl}`;
      }
      
      // แถม: ลบฟิลด์ที่ไม่จำเป็นออกเพื่อให้ API คลีนขึ้น
      delete ret.__v; 
      return ret;
    },
  },
}) 
export class Product {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, min: 0, type: Number, default: 0 })
  price: number;

  @Prop()
  description: string;

  @Prop({ type: String, default: 'black' })
  color: string;

  @Prop() // เก็บเป็น String (Path ของไฟล์) เช่น 'uploads/xxx-xxx.jpg'
  imageUrl: string;

}

export const ProductSchema = SchemaFactory.createForClass(Product);
