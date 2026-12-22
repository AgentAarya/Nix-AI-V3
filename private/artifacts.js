import { Document,Packer,Paragraph,HeadingLevel } from 'docx';
import PDFDocument from 'pdfkit';
import PptxGenJS from 'pptxgenjs';
import ExcelJS from 'exceljs';
import { PDFParse } from 'pdf-parse';
const types={txt:'text/plain',md:'text/markdown',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pdf:'application/pdf',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
export async function makeArtifact(format,title,content) {
  if(!types[format]) throw Error('Unsupported file format.');
  let data;
  if(format==='txt'||format==='md') data=Buffer.from(content);
  if(format==='docx') {
    const doc=new Document({sections:[{children:[new Paragraph({text:title,heading:HeadingLevel.TITLE}),...content.split('\n').map(line=>new Paragraph(line))]}]});
    data=await Packer.toBuffer(doc);
  }
  if(format==='pdf') {
    data=await new Promise((resolve,reject)=>{
      const doc=new PDFDocument({margin:45});const parts=[];doc.on('data',x=>parts.push(x));doc.on('end',()=>resolve(Buffer.concat(parts)));doc.on('error',reject);
      doc.fontSize(22).text(title);doc.moveDown().fontSize(11).text(content);doc.end();
    });
  }
  if(format==='xlsx'){
    const wb=new ExcelJS.Workbook(), sheet=wb.addWorksheet('Nix AI');
    // Tab-separated data; cell values remain strings, never executable formulas.
    content.split('\n').slice(0,2000).forEach(line=>sheet.addRow(line.split('\t').slice(0,50)));
    sheet.columns.forEach(col=>col.width=24);sheet.getRow(1).font={bold:true,color:{argb:'FF16697A'}};
    data=Buffer.from(await wb.xlsx.writeBuffer());
  }
  if(format==='pptx'){
    const deck=new PptxGenJS();deck.layout='LAYOUT_WIDE';deck.author='Nix AI';
    const sections=content.split(/\n(?=#+\s)/).flatMap(s=>{const lines=s.split('\n');const a=[];for(let i=0;i<lines.length;i+=8)a.push(lines.slice(i,i+8));return a;}).slice(0,40);
    for(const lines of sections){const slide=deck.addSlide();slide.background={color:'070600'};slide.addText(title,{x:.6,y:.35,w:12,h:.65,fontSize:28,bold:true,color:'FAC748'});slide.addText(lines.join('\n').slice(0,850),{x:.6,y:1.3,w:12,h:5.5,fontSize:20,color:'C5E7E2',breakLine:false,fit:'shrink'});}
    data=Buffer.from(await deck.write({outputType:'nodebuffer'}));
  }
  return {data,type:types[format]};
}
export async function readPdf(base64){
  const data=Buffer.from(base64,'base64');if(data.length>8*1024*1024||data.subarray(0,4).toString()!=='%PDF')throw Error('Use a PDF smaller than 8 MB.');
  const parser=new PDFParse({data});try {return (await parser.getText()).text.slice(0,100000);}finally{await parser.destroy();}
}
